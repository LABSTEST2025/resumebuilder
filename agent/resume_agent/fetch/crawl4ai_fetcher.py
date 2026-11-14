"""Offer fetcher backed by Crawl4AI and the browser egress guard."""

from __future__ import annotations

import asyncio
import re
from collections.abc import Awaitable, Callable, Mapping
from html import escape
from typing import Any, Final, Literal, Protocol

from crawl4ai import AsyncWebCrawler, BrowserConfig, CacheMode, CrawlerRunConfig
from crawl4ai.markdown_generation_strategy import DefaultMarkdownGenerator

from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.fetch.ports import FetchedPage
from resume_agent.fetch.safe_http import ByteBudget, SafeHttpClient, SafeResponse
from resume_agent.fetch.url_guard import GuardPolicy, resolve_allowed, url_target

BROWSER_TIMEOUT_S: Final[float] = 20.0
PAGE_TIMEOUT_MS: Final[int] = 15_000
DOCUMENT_MAX_BYTES: Final[int] = 5 * 1024 * 1024
SUBRESOURCE_TOTAL_BYTES: Final[int] = 10 * 1024 * 1024
MAX_SUBRESOURCES: Final[int] = 50
BLACK_HOLE_HOST: Final[str] = "127.0.0.1"
BLACK_HOLE_PORT: Final[int] = 9
BLACK_HOLE_PROXY: Final[str] = f"http://{BLACK_HOLE_HOST}:{BLACK_HOLE_PORT}"
WEBRTC_IP_HANDLING_POLICY: Final[str] = "--force-webrtc-ip-handling-policy=disable_non_proxied_udp"
ALLOWED_RESOURCE_TYPES: Final[frozenset[str]] = frozenset(
    {"document", "script", "stylesheet", "xhr", "fetch"}
)
HTML_CONTENT_TYPES: Final[frozenset[str]] = frozenset({"text/html", "application/xhtml+xml"})
_HEAD_TAG: Final[re.Pattern[str]] = re.compile(r"<head\b[^>]*>", re.IGNORECASE)
EXCLUDED_TAGS: Final[tuple[str, ...]] = ("nav", "footer", "script", "style")

_REQUEST_HEADERS_TO_DROP: Final[frozenset[str]] = frozenset(
    {
        "accept-encoding",
        "connection",
        "content-length",
        "host",
        "proxy-authorization",
        "proxy-connection",
        "te",
        "trailer",
        "transfer-encoding",
        "upgrade",
    }
)
_RESPONSE_HEADERS_TO_DROP: Final[frozenset[str]] = frozenset(
    {
        "connection",
        "content-length",
        "keep-alive",
        "proxy-authenticate",
        "proxy-authorization",
        "te",
        "trailer",
        "transfer-encoding",
        "upgrade",
    }
)


class _RouteRequest(Protocol):
    url: str
    headers: Mapping[str, str]
    resource_type: str


class RouteLike(Protocol):
    """Minimal Playwright route surface used by :class:`BrowserEgressGuard`."""

    request: _RouteRequest

    async def fulfill(
        self,
        *,
        status: int = 200,
        headers: Mapping[str, str] | None = None,
        body: bytes | None = None,
    ) -> None: ...

    async def abort(self, error_code: str | None = None) -> None: ...


class _RoutingUnsupported(Exception):
    """The Crawl4AI hook cannot install a Playwright route (fallback R1)."""


class BrowserEgressGuard:
    """Serve browser requests through :class:`SafeHttpClient`.

    The Crawl4AI browser has no connectivity of its own: every request is either
    fulfilled from the guarded client or aborted.  The main document is bounded
    to 5 MB; all sub-resources share a 10 MB budget and at most 50 requests.
    """

    def __init__(
        self,
        http: SafeHttpClient,
        *,
        document_max_bytes: int = DOCUMENT_MAX_BYTES,
        subresource_total_bytes: int = SUBRESOURCE_TOTAL_BYTES,
        max_subresources: int = MAX_SUBRESOURCES,
    ) -> None:
        self._http = http
        self._document_budget = ByteBudget(document_max_bytes)
        self._subresource_budget = ByteBudget(subresource_total_bytes)
        self._max_subresources = max_subresources
        self._main_document_seen = False
        self._subresource_count = 0
        self.routing_unsupported = False
        self.document_error: AppError | None = None
        self.document_url: str | None = None
        self.document_status: int | None = None
        self.blocked: list[str] = []

    async def handle(self, route: RouteLike) -> None:
        """Fulfil an allowed request or abort it, without ever reaching the web directly."""
        request = route.request
        resource_type = request.resource_type
        if resource_type not in ALLOWED_RESOURCE_TYPES:
            self.blocked.append(request.url)
            await route.abort()
            return

        is_main_document = resource_type == "document" and not self._main_document_seen
        if is_main_document:
            self._main_document_seen = True
        else:
            self._subresource_count += 1
            if self._subresource_count > self._max_subresources:
                self.blocked.append(request.url)
                await route.abort()
                return

        budget = self._document_budget if is_main_document else self._subresource_budget
        try:
            response = await self._http.get(
                request.url,
                headers=_forward_headers(request.headers),
                budget=budget,
            )
        except AppError as error:
            self.blocked.append(request.url)
            if is_main_document:
                self.document_error = error
            await route.abort()
            return

        if is_main_document:
            self.document_url = response.url
            self.document_status = response.status
        body = response.body
        if is_main_document and response.redirects > 0 and _is_html_response(response):
            # The browser requested the original URL: relative sub-resources
            # must resolve against the final one, so pin it with <base href>.
            body = _with_base_href(response)
        await route.fulfill(
            status=response.status,
            headers=_fulfill_headers(response.headers),
            body=body,
        )


def _forward_headers(headers: Mapping[str, str]) -> dict[str, str]:
    forwarded = {
        name: value
        for name, value in headers.items()
        if name.lower() not in _REQUEST_HEADERS_TO_DROP
    }
    forwarded["accept-encoding"] = "identity"
    return forwarded


def _fulfill_headers(headers: Mapping[str, str]) -> dict[str, str]:
    return {
        name: value
        for name, value in headers.items()
        if name.lower() not in _RESPONSE_HEADERS_TO_DROP
    }


def _install_guard(
    guard: BrowserEgressGuard,
) -> Callable[..., Awaitable[None]]:
    async def hook(page: object, context: object, **kwargs: object) -> None:
        del page, kwargs
        route = getattr(context, "route", None)
        if not callable(route):
            guard.routing_unsupported = True
            raise _RoutingUnsupported
        try:
            await route("**/*", guard.handle)
        except (AttributeError, NotImplementedError) as exc:
            guard.routing_unsupported = True
            raise _RoutingUnsupported from exc

    return hook


class Crawl4AIFetcher:
    """Default offer fetcher: local Chromium, no direct connectivity (NFR4)."""

    name: Literal["crawl4ai"] = "crawl4ai"

    def __init__(self, http: SafeHttpClient, policy: GuardPolicy) -> None:
        self._http = http
        self._policy = policy

    async def fetch(self, url: str) -> FetchedPage:
        """Validate the URL, then crawl it through the browser egress guard."""
        try:
            host, port = url_target(url)
            await resolve_allowed(host, port, self._policy)
        except AppError:
            raise
        except Exception:
            raise AppError(ErrorCode.FETCH_UNREACHABLE) from None

        guard = BrowserEgressGuard(self._http)
        try:
            async with asyncio.timeout(BROWSER_TIMEOUT_S):
                try:
                    return await self._crawl(url, guard)
                except _RoutingUnsupported:
                    return await self._fetch_raw(url)
        except AppError:
            raise
        except TimeoutError:
            raise AppError(ErrorCode.FETCH_TIMEOUT) from None
        except Exception:
            raise AppError(ErrorCode.FETCH_UNREACHABLE) from None

    async def _crawl(self, url: str, guard: BrowserEgressGuard) -> FetchedPage:
        await _assert_black_hole_proxy_is_closed()
        try:
            async with AsyncWebCrawler(config=_browser_config()) as crawler:
                crawler.crawler_strategy.set_hook("on_page_context_created", _install_guard(guard))
                result = await crawler.arun(url=url, config=_run_config())
        except AppError:
            raise
        except Exception:
            if guard.routing_unsupported:
                raise _RoutingUnsupported from None
            if guard.document_error is not None:
                raise guard.document_error from None
            raise
        if guard.routing_unsupported:
            # Crawl4AI swallows hook exceptions and returns a failed result, so the
            # flag set by the hook is the only reliable signal (R1).
            raise _RoutingUnsupported
        if guard.document_error is not None:
            raise guard.document_error
        status = _status_code(result)
        if status is not None and status >= 400:
            raise AppError(ErrorCode.FETCH_EMPTY)
        markdown = _markdown(result)
        if not markdown.strip():
            raise AppError(ErrorCode.FETCH_EMPTY)
        return FetchedPage(url=guard.document_url or url, markdown=markdown)

    async def _fetch_raw(self, url: str) -> FetchedPage:
        """Fallback R1: fetch the HTML with the guarded client, then render ``raw:``."""
        response = await self._http.get(url)
        if response.status >= 400:
            raise AppError(ErrorCode.FETCH_EMPTY)
        html = _decode_html(response)
        if not html.strip():
            raise AppError(ErrorCode.FETCH_EMPTY)
        await _assert_black_hole_proxy_is_closed()
        async with AsyncWebCrawler(config=_browser_config()) as crawler:
            result = await crawler.arun(url=f"raw:{html}", config=_run_config())
        markdown = _markdown(result)
        if not markdown.strip():
            raise AppError(ErrorCode.FETCH_EMPTY)
        return FetchedPage(url=response.url or url, markdown=markdown)


async def _assert_black_hole_proxy_is_closed() -> None:
    """Fail closed if something listens on the black-hole proxy port.

    The browser containment assumes that ``127.0.0.1:9`` refuses connections:
    any local process bound there would receive every un-intercepted request
    as a proxy and could answer it (NFR4).  A successful TCP connection means
    the assumption is broken, so the fetch must not start the browser.
    """
    try:
        async with asyncio.timeout(1.0):
            _, writer = await asyncio.open_connection(BLACK_HOLE_HOST, BLACK_HOLE_PORT)
    except (OSError, TimeoutError):
        return
    writer.close()
    await writer.wait_closed()
    raise AppError(ErrorCode.FETCH_UNREACHABLE)


def _browser_config() -> Any:
    return BrowserConfig(
        headless=True,
        text_mode=True,
        verbose=False,
        extra_args=[
            f"--proxy-server={BLACK_HOLE_PROXY}",
            "--proxy-bypass-list=<-loopback>",
            # Chromium's proxy does not cover WebRTC UDP: without this, a page
            # could send STUN datagrams to internal addresses (NFR4, §7.4).
            WEBRTC_IP_HANDLING_POLICY,
        ],
    )


def _run_config() -> Any:
    return CrawlerRunConfig(
        cache_mode=CacheMode.BYPASS,
        page_timeout=PAGE_TIMEOUT_MS,
        wait_until="domcontentloaded",
        markdown_generator=DefaultMarkdownGenerator(),
        excluded_tags=list(EXCLUDED_TAGS),
        verbose=False,
    )


def _status_code(result: object) -> int | None:
    status = getattr(result, "status_code", None)
    return status if isinstance(status, int) else None


def _markdown(result: object) -> str:
    markdown = getattr(result, "markdown", None)
    if markdown is None:
        return ""
    return str(markdown)


def _is_html_response(response: SafeResponse) -> bool:
    content_type = response.headers.get("content-type", "")
    media_type = content_type.split(";", 1)[0].strip().lower()
    return media_type in HTML_CONTENT_TYPES


def _charset(response: SafeResponse) -> str:
    content_type = response.headers.get("content-type", "")
    for parameter in content_type.split(";")[1:]:
        name, _, value = parameter.strip().partition("=")
        if name.lower() == "charset" and value:
            return value.strip().strip("\"'")
    return "utf-8"


def _decode_html(response: SafeResponse) -> str:
    try:
        return response.body.decode(_charset(response), errors="replace")
    except LookupError:
        return response.body.decode("utf-8", errors="replace")


def _with_base_href(response: SafeResponse) -> bytes:
    """Return the HTML body with a ``<base href>`` pinned to the final URL."""
    html = _decode_html(response)
    tag = f'<base href="{escape(response.url, quote=True)}">'
    head = _HEAD_TAG.search(html)
    html = tag + html if head is None else html[: head.end()] + tag + html[head.end() :]
    try:
        return html.encode(_charset(response), errors="replace")
    except LookupError:
        return html.encode("utf-8", errors="replace")
