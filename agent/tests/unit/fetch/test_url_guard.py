"""Unit tests for the SSRF guard (FR15, NFR6)."""

from __future__ import annotations

import socket
from ipaddress import ip_address

import pytest

from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.fetch.url_guard import (
    GuardPolicy,
    check_scheme,
    is_ip_allowed,
    resolve_allowed,
    url_target,
)

PUBLIC = GuardPolicy(allow_localhost=False)
LOCAL = GuardPolicy(allow_localhost=True)


def _fake_getaddrinfo(
    monkeypatch: pytest.MonkeyPatch,
    mapping: dict[str, list[str]],
    calls: list[str] | None = None,
) -> None:
    def fake(host: str, port: int, *args: object, **kwargs: object) -> list[tuple]:
        del args, kwargs
        if calls is not None:
            calls.append(host)
        addresses = mapping[host]
        results = []
        for value in addresses:
            family = socket.AF_INET6 if ":" in value else socket.AF_INET
            results.append((family, socket.SOCK_STREAM, 6, "", (value, port)))
        return results

    monkeypatch.setattr(socket, "getaddrinfo", fake)


@pytest.mark.parametrize(
    "url",
    [
        "http://example.com/",
        "https://example.com/offre?q=1#top",
        "http://example.com:8080/offre",
        "HTTPS://Example.COM/offre",
    ],
)
def test_http_and_https_urls_are_accepted(url: str) -> None:
    split = check_scheme(url)
    assert split.hostname == "example.com"


@pytest.mark.parametrize(
    "url",
    [
        "ftp://example.com/",
        "file:///etc/passwd",
        "javascript:alert(1)",
        "//example.com/offre",
        "http:///offre",
        "http://",
        "http://user:pass@example.com/",
        "http://user@example.com/",
        "http://example.com:99999/",
        "http://example.com:0/",
    ],
)
def test_other_schemes_credentials_and_invalid_ports_are_refused(url: str) -> None:
    with pytest.raises(AppError) as excinfo:
        check_scheme(url)
    assert excinfo.value.code is ErrorCode.URL_SCHEME_NOT_ALLOWED


@pytest.mark.parametrize(
    ("url", "expected"),
    [
        ("http://example.com/x", ("example.com", 80)),
        ("https://example.com/x", ("example.com", 443)),
        ("https://example.com:8443/x", ("example.com", 8443)),
    ],
)
def test_url_target_uses_the_effective_port(url: str, expected: tuple[str, int]) -> None:
    assert url_target(url) == expected


@pytest.mark.parametrize(
    "value",
    [
        "8.8.8.8",
        "1.1.1.1",
        "93.184.216.34",
        "2606:4700:4700::1111",
        "::ffff:8.8.8.8",
    ],
)
def test_public_addresses_are_allowed(value: str) -> None:
    assert is_ip_allowed(ip_address(value), PUBLIC) is True


@pytest.mark.parametrize(
    "value",
    [
        "10.0.0.1",
        "10.255.255.255",
        "172.16.0.1",
        "172.31.255.255",
        "192.168.0.1",
        "192.168.255.255",
        "169.254.0.1",
        "169.254.169.254",
        "100.64.0.1",
        "100.127.255.255",
        "192.0.2.1",
        "240.0.0.1",
        "0.0.0.0",  # noqa: S104 - test data, never bound
        "::",
        "fc00::1",
        "fd00::1",
        "fdff:ffff::1",
        "fec0::1",
        "fe80::1",
        "febf::1",
        "2001:db8::1",
        "224.0.0.1",
        "239.255.255.250",
        "ff02::1",
        "ff05::1",
        "::ffff:10.0.0.1",
        "::ffff:192.168.1.1",
        "::ffff:169.254.169.254",
    ],
)
def test_private_link_local_shared_multicast_and_mapped_addresses_are_refused(
    value: str,
) -> None:
    assert is_ip_allowed(ip_address(value), PUBLIC) is False


@pytest.mark.parametrize("value", ["127.0.0.1", "127.255.255.254", "::1", "::ffff:127.0.0.1"])
def test_loopback_is_allowed_only_with_the_option(value: str) -> None:
    address = ip_address(value)
    assert is_ip_allowed(address, PUBLIC) is False
    assert is_ip_allowed(address, LOCAL) is True


@pytest.mark.parametrize(
    "value",
    ["169.254.169.254", "10.0.0.1", "192.168.1.1", "::ffff:169.254.169.254"],
)
def test_the_localhost_option_never_allows_private_or_link_local(value: str) -> None:
    assert is_ip_allowed(ip_address(value), LOCAL) is False


async def test_localhost_is_refused_without_the_option(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[str] = []
    _fake_getaddrinfo(monkeypatch, {"localhost": ["127.0.0.1"]}, calls)
    with pytest.raises(AppError) as excinfo:
        await resolve_allowed("localhost", 80, PUBLIC)
    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED
    assert calls == []


async def test_dot_localhost_is_refused_without_the_option() -> None:
    with pytest.raises(AppError) as excinfo:
        await resolve_allowed("offre.localhost", 80, PUBLIC)
    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED


async def test_uppercase_localhost_is_refused_without_the_option() -> None:
    with pytest.raises(AppError) as excinfo:
        await resolve_allowed("LOCALHOST", 80, PUBLIC)
    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED


async def test_the_option_allows_dot_localhost(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_getaddrinfo(monkeypatch, {"offre.localhost": ["127.0.0.1"]})
    assert await resolve_allowed("offre.localhost", 80, LOCAL) == [ip_address("127.0.0.1")]


async def test_the_option_allows_localhost_loopback(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_getaddrinfo(monkeypatch, {"localhost": ["127.0.0.1", "::1"]})
    assert await resolve_allowed("localhost", 80, LOCAL) == [
        ip_address("127.0.0.1"),
        ip_address("::1"),
    ]


async def test_dns_failure_is_fetch_unreachable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def failing(*args: object, **kwargs: object) -> list[tuple]:
        del args, kwargs
        raise socket.gaierror(-2, "Name or service not known")

    monkeypatch.setattr(socket, "getaddrinfo", failing)
    with pytest.raises(AppError) as excinfo:
        await resolve_allowed("missing.test", 80, PUBLIC)
    assert excinfo.value.code is ErrorCode.FETCH_UNREACHABLE


async def test_one_forbidden_address_refuses_the_whole_host(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_getaddrinfo(monkeypatch, {"mixed.test": ["93.184.216.34", "10.0.0.5"]})
    with pytest.raises(AppError) as excinfo:
        await resolve_allowed("mixed.test", 80, PUBLIC)
    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED


async def test_public_resolution_returns_every_unique_address(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_getaddrinfo(
        monkeypatch,
        {
            "example.test": [
                "93.184.216.34",
                "2606:4700:4700::1111",
                "93.184.216.34",
            ]
        },
    )
    assert await resolve_allowed("example.test", 80, PUBLIC) == [
        ip_address("93.184.216.34"),
        ip_address("2606:4700:4700::1111"),
    ]


async def test_ip_literals_skip_dns(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[str] = []
    _fake_getaddrinfo(monkeypatch, {"93.184.216.34": ["93.184.216.34"]}, calls)
    assert await resolve_allowed("93.184.216.34", 80, PUBLIC) == [ip_address("93.184.216.34")]
    assert calls == []


async def test_forbidden_ip_literal_is_refused_without_dns(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[str] = []
    _fake_getaddrinfo(monkeypatch, {"169.254.169.254": ["169.254.169.254"]}, calls)
    with pytest.raises(AppError) as excinfo:
        await resolve_allowed("169.254.169.254", 80, PUBLIC)
    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED
    assert calls == []


async def test_empty_host_is_refused() -> None:
    with pytest.raises(AppError) as excinfo:
        await resolve_allowed("   ", 80, PUBLIC)
    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED


async def test_resolution_without_addresses_is_unreachable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_getaddrinfo(monkeypatch, {"empty.test": []})
    with pytest.raises(AppError) as excinfo:
        await resolve_allowed("empty.test", 80, PUBLIC)
    assert excinfo.value.code is ErrorCode.FETCH_UNREACHABLE
