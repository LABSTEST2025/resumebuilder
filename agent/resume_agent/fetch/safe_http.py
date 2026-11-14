"""HTTP client whose DNS resolution and connection are guarded."""

from __future__ import annotations

import asyncio
from collections.abc import Iterable, Mapping
from dataclasses import dataclass
from typing import Final
from urllib.parse import urljoin

import httpcore
from httpcore import (
    SOCKET_OPTION,
    AnyIOBackend,
    AsyncNetworkBackend,
    AsyncNetworkStream,
)

from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.fetch.url_guard import (
    GuardPolicy,
    IPAddress,
    resolve_allowed,
    url_target,
)

REDIRECT_STATUSES: Final[frozenset[int]] = frozenset({301, 302, 303, 307, 308})
DEFAULT_REQUEST_HEADERS: Final[Mapping[str, str]] = {
    "User-Agent": "AtelierCV/1.0",
    "Accept": "*/*",
    "Accept-Encoding": "identity",
}


@dataclass(frozen=True)
class Limits:
    """Hard bounds applied to every retrieval (NFR5)."""

    total_timeout_s: float = 20.0
    max_body_bytes: int = 5 * 1024 * 1024
    max_redirects: int = 5


@dataclass
class ByteBudget:
    """Shared byte budget, used to bound the sub-resources of one page."""

    max_bytes: int
    used: int = 0

    @property
    def remaining(self) -> int:
        return self.max_bytes - self.used

    def consume(self, size: int) -> None:
        if size > self.remaining:
            raise AppError(ErrorCode.FETCH_TOO_LARGE)
        self.used += size


@dataclass(frozen=True)
class SafeResponse:
    """A fully read response; redirects have already been followed."""

    url: str
    status: int
    headers: Mapping[str, str]
    body: bytes
    redirects: int


class GuardedNetworkBackend(AsyncNetworkBackend):
    """Resolve, validate and connect to the validated IP (anti DNS rebinding).

    ``SafeHttpClient`` calls :meth:`validate` before each hop; :meth:`connect_tcp`
    then uses the address list produced by that validation instead of resolving
    the host name again.  The host name itself is still used by ``httpcore`` for
    the ``Host`` header and the TLS SNI.
    """

    def __init__(self, policy: GuardPolicy, *, backend: AsyncNetworkBackend | None = None) -> None:
        self._policy = policy
        self._backend = backend if backend is not None else AnyIOBackend()
        self._validated: dict[tuple[str, int], list[IPAddress]] = {}

    @property
    def policy(self) -> GuardPolicy:
        """The policy applied to every resolved address."""
        return self._policy

    async def validate(self, host: str, port: int) -> list[IPAddress]:
        """Resolve and validate `host`, and remember the addresses for the connection."""
        addresses = await resolve_allowed(host, port, self._policy)
        self._validated[(host.lower(), port)] = addresses
        return addresses

    def discard(self, host: str, port: int) -> None:
        """Forget a validated address list once the request is over."""
        self._validated.pop((host.lower(), port), None)

    async def connect_tcp(
        self,
        host: str,
        port: int,
        timeout: float | None = None,  # noqa: ASYNC109 - httpcore network backend interface
        local_address: str | None = None,
        socket_options: Iterable[SOCKET_OPTION] | None = None,
    ) -> AsyncNetworkStream:
        key = (host.lower(), port)
        addresses = self._validated.pop(key, None)
        if addresses is None:
            addresses = await self.validate(host, port)
            self._validated.pop(key, None)
        last_error: Exception | None = None
        for address in addresses:
            try:
                return await self._backend.connect_tcp(
                    str(address),
                    port,
                    timeout=timeout,
                    local_address=local_address,
                    socket_options=socket_options,
                )
            except Exception as exc:  # try the next validated address
                last_error = exc
        if last_error is not None:
            raise last_error
        raise AppError(ErrorCode.FETCH_UNREACHABLE)

    async def connect_unix_socket(
        self,
        path: str,
        timeout: float | None = None,  # noqa: ASYNC109 - httpcore network backend interface
        socket_options: Iterable[SOCKET_OPTION] | None = None,
    ) -> AsyncNetworkStream:
        return await self._backend.connect_unix_socket(
            path, timeout=timeout, socket_options=socket_options
        )

    async def sleep(self, seconds: float) -> None:
        await self._backend.sleep(seconds)


class SafeHttpClient:
    """The only HTTP client allowed to reach the web (FR15, NFR6).

    It never reads ``HTTP(S)_PROXY``: ``httpcore`` is used directly, with a
    guarded network backend.
    """

    def __init__(
        self,
        policy: GuardPolicy,
        limits: Limits = Limits(),
        *,
        backend: AsyncNetworkBackend | None = None,
    ) -> None:
        self._limits = limits
        if backend is None:
            self._backend = GuardedNetworkBackend(policy)
        elif isinstance(backend, GuardedNetworkBackend):
            self._backend = backend
        else:
            self._backend = GuardedNetworkBackend(policy, backend=backend)

    @property
    def policy(self) -> GuardPolicy:
        """The effective policy of the guarded network backend."""
        return self._backend.policy

    async def get(
        self,
        url: str,
        *,
        headers: Mapping[str, str] | None = None,
        budget: ByteBudget | None = None,
    ) -> SafeResponse:
        """Retrieve `url`, following at most ``limits.max_redirects`` validated redirects."""
        try:
            async with asyncio.timeout(self._limits.total_timeout_s):
                return await self._get(url, headers=headers, budget=budget)
        except AppError:
            raise
        except (TimeoutError, httpcore.TimeoutException):
            raise AppError(ErrorCode.FETCH_TIMEOUT) from None
        except (httpcore.NetworkError, httpcore.ProtocolError, OSError):
            raise AppError(ErrorCode.FETCH_UNREACHABLE) from None
        except Exception:
            raise AppError(ErrorCode.FETCH_UNREACHABLE) from None

    async def _get(
        self,
        url: str,
        *,
        headers: Mapping[str, str] | None,
        budget: ByteBudget | None,
    ) -> SafeResponse:
        current = url
        redirects = 0
        while True:
            host, port = url_target(current)
            await self._validate(host, port)
            merged_headers: dict[str, str] = dict(DEFAULT_REQUEST_HEADERS)
            if headers:
                merged_headers.update(headers)
            request_headers = list(merged_headers.items())
            try:
                async with (
                    httpcore.AsyncConnectionPool(
                        network_backend=self._backend,
                        http2=False,
                        retries=0,
                    ) as pool,
                    pool.stream("GET", current, headers=request_headers) as response,
                ):
                    body = await self._read_body(response, budget)
                    status = int(response.status)
                    response_headers = _decode_headers(response.headers)
            finally:
                self._backend.discard(host, port)
            location = response_headers.get("location")
            if status in REDIRECT_STATUSES and location:
                if redirects >= self._limits.max_redirects:
                    raise AppError(ErrorCode.FETCH_TOO_LARGE)
                current = urljoin(current, location)
                redirects += 1
                continue
            return SafeResponse(
                url=current,
                status=status,
                headers=response_headers,
                body=body,
                redirects=redirects,
            )

    async def _validate(self, host: str, port: int) -> None:
        await self._backend.validate(host, port)

    async def _read_body(self, response: httpcore.Response, budget: ByteBudget | None) -> bytes:
        chunks: list[bytes] = []
        total = 0
        async for chunk in response.aiter_stream():
            total += len(chunk)
            if total > self._limits.max_body_bytes:
                raise AppError(ErrorCode.FETCH_TOO_LARGE)
            if budget is not None:
                budget.consume(len(chunk))
            chunks.append(chunk)
        return b"".join(chunks)


def _decode_headers(headers: list[tuple[bytes, bytes]]) -> dict[str, str]:
    decoded: dict[str, str] = {}
    for name, value in headers:
        decoded[name.decode("latin-1").lower()] = value.decode("latin-1")
    return decoded
