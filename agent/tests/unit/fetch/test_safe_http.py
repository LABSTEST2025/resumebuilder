"""Unit tests for the guarded HTTP client (FR15, NFR5, NFR6)."""

from __future__ import annotations

import asyncio
import socket
from collections.abc import Iterable

import httpcore
import pytest

from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.fetch import safe_http as safe_http_module
from resume_agent.fetch.safe_http import (
    ByteBudget,
    GuardedNetworkBackend,
    Limits,
    SafeHttpClient,
)
from resume_agent.fetch.url_guard import GuardPolicy

PUBLIC = GuardPolicy(allow_localhost=False)


def _raw(
    status: int,
    body: bytes = b"",
    headers: dict[str, str] | None = None,
) -> bytes:
    merged = {"Content-Length": str(len(body))}
    if headers:
        merged.update(headers)
    lines = [f"HTTP/1.1 {status} OK", *(f"{name}: {value}" for name, value in merged.items())]
    return ("\r\n".join(lines) + "\r\n\r\n").encode("latin-1") + body


def _fake_dns(
    monkeypatch: pytest.MonkeyPatch,
    mapping: dict[str, list[str]],
    calls: list[str] | None = None,
) -> None:
    def fake(host: str, port: int, *args: object, **kwargs: object) -> list[tuple]:
        del args, kwargs
        if calls is not None:
            calls.append(host)
        return [
            (
                socket.AF_INET6 if ":" in address else socket.AF_INET,
                socket.SOCK_STREAM,
                6,
                "",
                (address, port),
            )
            for address in mapping[host]
        ]

    monkeypatch.setattr(socket, "getaddrinfo", fake)


class SequenceBackend(httpcore.AsyncNetworkBackend):
    """Return one canned raw HTTP response per TCP connection."""

    def __init__(self, responses: list[bytes]) -> None:
        self._responses = list(responses)
        self.connections: list[tuple[str, int]] = []

    async def connect_tcp(
        self,
        host: str,
        port: int,
        timeout: float | None = None,  # noqa: ASYNC109 - httpcore network backend interface
        local_address: str | None = None,
        socket_options: Iterable[httpcore.SOCKET_OPTION] | None = None,
    ) -> httpcore.AsyncNetworkStream:
        del timeout, local_address, socket_options
        self.connections.append((host, port))
        return httpcore.AsyncMockStream([self._responses.pop(0)])

    async def sleep(self, seconds: float) -> None:
        await asyncio.sleep(seconds)


class SlowBackend(httpcore.AsyncNetworkBackend):
    async def connect_tcp(
        self,
        host: str,
        port: int,
        timeout: float | None = None,  # noqa: ASYNC109 - httpcore network backend interface
        local_address: str | None = None,
        socket_options: Iterable[httpcore.SOCKET_OPTION] | None = None,
    ) -> httpcore.AsyncNetworkStream:
        del host, port, timeout, local_address, socket_options
        await asyncio.sleep(10)
        raise AssertionError("unreachable")

    async def sleep(self, seconds: float) -> None:
        await asyncio.sleep(seconds)


class FailingBackend(httpcore.AsyncNetworkBackend):
    async def connect_tcp(
        self,
        host: str,
        port: int,
        timeout: float | None = None,  # noqa: ASYNC109 - httpcore network backend interface
        local_address: str | None = None,
        socket_options: Iterable[httpcore.SOCKET_OPTION] | None = None,
    ) -> httpcore.AsyncNetworkStream:
        del host, port, timeout, local_address, socket_options
        raise OSError("connection refused")

    async def sleep(self, seconds: float) -> None:
        await asyncio.sleep(seconds)


def _client(
    backend: httpcore.AsyncNetworkBackend,
    *,
    limits: Limits | None = None,
    policy: GuardPolicy = PUBLIC,
) -> SafeHttpClient:
    return SafeHttpClient(
        policy,
        limits if limits is not None else Limits(),
        backend=backend,
    )


async def test_get_returns_the_body_and_connects_to_the_validated_ip(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[str] = []
    _fake_dns(monkeypatch, {"example.test": ["93.184.216.34"]}, calls)
    backend = SequenceBackend([_raw(200, b"<h1>Offre</h1>", {"Content-Type": "text/html"})])

    response = await _client(backend).get("http://example.test/offre")

    assert response.status == 200
    assert response.body == b"<h1>Offre</h1>"
    assert response.url == "http://example.test/offre"
    assert response.redirects == 0
    assert response.headers["content-type"] == "text/html"
    assert backend.connections == [("93.184.216.34", 80)]
    assert calls == ["example.test"]


async def test_redirects_are_followed_and_each_target_is_resolved(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[str] = []
    _fake_dns(
        monkeypatch,
        {"first.test": ["93.184.216.34"], "second.test": ["93.184.216.35"]},
        calls,
    )
    backend = SequenceBackend(
        [
            _raw(302, headers={"Location": "http://second.test/final"}),
            _raw(200, b"ok"),
        ]
    )

    response = await _client(backend).get("http://first.test/start")

    assert response.url == "http://second.test/final"
    assert response.redirects == 1
    assert backend.connections == [
        ("93.184.216.34", 80),
        ("93.184.216.35", 80),
    ]
    assert calls == ["first.test", "second.test"]


async def test_a_redirect_to_a_link_local_address_is_refused_before_connecting(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_dns(monkeypatch, {"example.test": ["93.184.216.34"]})
    backend = SequenceBackend(
        [
            _raw(
                302,
                headers={"Location": "http://169.254.169.254/latest/meta-data/"},
            )
        ]
    )

    with pytest.raises(AppError) as excinfo:
        await _client(backend).get("http://example.test/redirect")

    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED
    assert backend.connections == [("93.184.216.34", 80)]


async def test_a_redirect_to_localhost_is_refused_without_the_option(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_dns(monkeypatch, {"example.test": ["93.184.216.34"]})
    backend = SequenceBackend([_raw(302, headers={"Location": "http://127.0.0.1/private"})])

    with pytest.raises(AppError) as excinfo:
        await _client(backend).get("http://example.test/redirect")

    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED
    assert backend.connections == [("93.184.216.34", 80)]


async def test_a_relative_redirect_is_followed(monkeypatch: pytest.MonkeyPatch) -> None:
    _fake_dns(monkeypatch, {"example.test": ["93.184.216.34"]})
    backend = SequenceBackend([_raw(301, headers={"Location": "/final"}), _raw(200, b"final")])

    response = await _client(backend).get("http://example.test/start")

    assert response.url == "http://example.test/final"
    assert response.redirects == 1


async def test_more_than_five_redirects_is_too_large(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    mapping = {f"r{index}.test": ["93.184.216.34"] for index in range(6)}
    _fake_dns(monkeypatch, mapping)
    responses = [
        _raw(302, headers={"Location": f"http://r{index + 1}.test/"}) for index in range(6)
    ]
    backend = SequenceBackend(responses)

    with pytest.raises(AppError) as excinfo:
        await _client(backend).get("http://r0.test/")

    assert excinfo.value.code is ErrorCode.FETCH_TOO_LARGE
    assert len(backend.connections) == 6


async def test_a_body_over_five_megabytes_is_too_large(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_dns(monkeypatch, {"big.test": ["93.184.216.34"]})
    body = b"x" * (5 * 1024 * 1024 + 1)
    backend = SequenceBackend([_raw(200, body)])

    with pytest.raises(AppError) as excinfo:
        await _client(backend).get("http://big.test/")

    assert excinfo.value.code is ErrorCode.FETCH_TOO_LARGE


async def test_a_slow_connection_is_fetch_timeout(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_dns(monkeypatch, {"slow.test": ["93.184.216.34"]})
    client = _client(SlowBackend(), limits=Limits(total_timeout_s=0.05))

    with pytest.raises(AppError) as excinfo:
        await client.get("http://slow.test/")

    assert excinfo.value.code is ErrorCode.FETCH_TIMEOUT


async def test_a_connection_error_is_fetch_unreachable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_dns(monkeypatch, {"down.test": ["93.184.216.34"]})
    client = _client(FailingBackend())

    with pytest.raises(AppError) as excinfo:
        await client.get("http://down.test/")

    assert excinfo.value.code is ErrorCode.FETCH_UNREACHABLE


async def test_dns_failure_is_fetch_unreachable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    def failing(*args: object, **kwargs: object) -> list[tuple]:
        del args, kwargs
        raise socket.gaierror(-2, "Name or service not known")

    monkeypatch.setattr(socket, "getaddrinfo", failing)

    with pytest.raises(AppError) as excinfo:
        await _client(SequenceBackend([])).get("http://missing.test/")

    assert excinfo.value.code is ErrorCode.FETCH_UNREACHABLE


async def test_http_proxy_environment_variables_are_ignored(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setenv("HTTP_PROXY", "http://127.0.0.1:9")
    monkeypatch.setenv("HTTPS_PROXY", "http://127.0.0.1:9")
    monkeypatch.setenv("ALL_PROXY", "http://127.0.0.1:9")
    seen: dict[str, object] = {}
    real_pool = safe_http_module.httpcore.AsyncConnectionPool

    class SpyPool(real_pool):
        def __init__(self, *args: object, **kwargs: object) -> None:
            seen.update(kwargs)
            super().__init__(*args, **kwargs)

    monkeypatch.setattr(safe_http_module.httpcore, "AsyncConnectionPool", SpyPool)
    _fake_dns(monkeypatch, {"example.test": ["93.184.216.34"]})
    backend = SequenceBackend([_raw(200, b"ok")])

    response = await _client(backend).get("http://example.test/")

    assert response.body == b"ok"
    assert seen.get("proxy") is None


async def test_a_shared_budget_bounds_the_total_body(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_dns(monkeypatch, {"example.test": ["93.184.216.34"]})
    budget = ByteBudget(3)
    backend = SequenceBackend([_raw(200, b"abcd")])

    with pytest.raises(AppError) as excinfo:
        await _client(backend).get("http://example.test/", budget=budget)

    assert excinfo.value.code is ErrorCode.FETCH_TOO_LARGE


async def test_a_shared_budget_records_the_consumed_bytes(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_dns(monkeypatch, {"example.test": ["93.184.216.34"]})
    budget = ByteBudget(10)
    backend = SequenceBackend([_raw(200, b"abcd")])

    await _client(backend).get("http://example.test/", budget=budget)

    assert budget.used == 4
    assert budget.remaining == 6


def test_default_limits_match_the_specification() -> None:
    limits = Limits()
    assert limits.total_timeout_s == 20.0
    assert limits.max_body_bytes == 5 * 1024 * 1024
    assert limits.max_redirects == 5


def test_the_client_exposes_the_policy_of_its_backend() -> None:
    backend = GuardedNetworkBackend(PUBLIC)
    client = SafeHttpClient(GuardPolicy(allow_localhost=True), backend=backend)

    assert client.policy == PUBLIC


async def test_the_validated_address_is_forgotten_after_connecting(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_dns(monkeypatch, {"example.test": ["93.184.216.34"]})
    backend = GuardedNetworkBackend(PUBLIC, backend=SequenceBackend([_raw(200, b"ok")]))

    await backend.validate("example.test", 80)
    assert ("example.test", 80) in backend._validated

    await backend.connect_tcp("example.test", 80)

    assert backend._validated == {}


async def test_connect_without_a_previous_validation_leaves_no_entry(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _fake_dns(monkeypatch, {"example.test": ["93.184.216.34"]})
    backend = GuardedNetworkBackend(PUBLIC, backend=SequenceBackend([_raw(200, b"ok")]))

    await backend.connect_tcp("example.test", 80)

    assert backend._validated == {}
