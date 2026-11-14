"""SSRF guard: scheme, DNS resolution and IP policy checks."""

from __future__ import annotations

import asyncio
import socket
from dataclasses import dataclass
from ipaddress import IPv4Address, IPv6Address, ip_address
from urllib.parse import SplitResult, urlsplit

from resume_agent.domain.errors import AppError, ErrorCode

IPAddress = IPv4Address | IPv6Address

_ALLOWED_SCHEMES = frozenset({"http", "https"})


@dataclass(frozen=True)
class GuardPolicy:
    """Policy applied to every retrieved host and to every redirect target."""

    allow_localhost: bool = False


def check_scheme(url: str) -> SplitResult:
    """Validate the URL shape and return its split form.

    Only ``http`` and ``https`` are accepted, credentials are refused and the
    port must be a valid TCP port.  Raises ``url_scheme_not_allowed`` otherwise.
    """
    try:
        split = urlsplit(url)
        hostname = split.hostname
        port = split.port
    except ValueError:
        raise AppError(ErrorCode.URL_SCHEME_NOT_ALLOWED) from None
    if split.scheme not in _ALLOWED_SCHEMES:
        raise AppError(ErrorCode.URL_SCHEME_NOT_ALLOWED)
    if not split.netloc or "@" in split.netloc or not hostname:
        raise AppError(ErrorCode.URL_SCHEME_NOT_ALLOWED)
    if port is not None and not 1 <= port <= 65535:
        raise AppError(ErrorCode.URL_SCHEME_NOT_ALLOWED)
    return split


def url_target(url: str) -> tuple[str, int]:
    """Return the validated host and effective port of `url`."""
    split = check_scheme(url)
    if split.hostname is None:
        raise AppError(ErrorCode.URL_SCHEME_NOT_ALLOWED)
    port = split.port or (443 if split.scheme == "https" else 80)
    return split.hostname, port


def is_ip_allowed(ip: IPAddress, policy: GuardPolicy) -> bool:
    """Return whether `ip` may be contacted under `policy`.

    IPv4-mapped IPv6 addresses are normalized first.  The localhost option adds
    loopback only; link-local, private, shared, multicast, unspecified and
    reserved ranges stay refused.
    """
    if isinstance(ip, IPv6Address):
        mapped = ip.ipv4_mapped
        if mapped is not None:
            ip = mapped
    if policy.allow_localhost and ip.is_loopback:
        return True
    if ip.is_multicast or ip.is_unspecified or ip.is_reserved:
        return False
    if isinstance(ip, IPv6Address) and ip.is_site_local:
        return False
    return ip.is_global


async def resolve_allowed(host: str, port: int, policy: GuardPolicy) -> list[IPAddress]:
    """Resolve `host` and return its addresses, or raise a precise `AppError`.

    ``localhost`` and ``*.localhost`` are refused unless the policy allows
    loopback.  A DNS failure is ``fetch_unreachable``.  If one of the resolved
    addresses is forbidden, the whole host is refused (prudent refusal, R7).
    """
    normalized = host.strip().lower().rstrip(".")
    if not normalized:
        raise AppError(ErrorCode.URL_HOST_NOT_ALLOWED)
    if _is_localhost_name(normalized) and not policy.allow_localhost:
        raise AppError(ErrorCode.URL_HOST_NOT_ALLOWED)

    addresses = _literal_addresses(normalized)
    if addresses is None:
        addresses = await _resolve(normalized, port)
    if not addresses:
        raise AppError(ErrorCode.FETCH_UNREACHABLE)
    for address in addresses:
        if not is_ip_allowed(address, policy):
            raise AppError(ErrorCode.URL_HOST_NOT_ALLOWED)
    return addresses


def _is_localhost_name(host: str) -> bool:
    return host == "localhost" or host.endswith(".localhost")


def _literal_addresses(host: str) -> list[IPAddress] | None:
    try:
        return [ip_address(host)]
    except ValueError:
        return None


async def _resolve(host: str, port: int) -> list[IPAddress]:
    loop = asyncio.get_running_loop()
    try:
        infos = await loop.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    except (socket.gaierror, OSError, UnicodeError):
        raise AppError(ErrorCode.FETCH_UNREACHABLE) from None
    addresses: list[IPAddress] = []
    for info in infos:
        try:
            address = ip_address(info[4][0])
        except (IndexError, ValueError):
            continue
        if address not in addresses:
            addresses.append(address)
    return addresses
