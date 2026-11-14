"""Unit tests for the Crawl4AI fetcher that do not need a browser."""

from __future__ import annotations

import asyncio
from dataclasses import dataclass
from typing import ClassVar

import pytest

from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.fetch import crawl4ai_fetcher
from resume_agent.fetch.crawl4ai_fetcher import BrowserEgressGuard, Crawl4AIFetcher
from resume_agent.fetch.ports import FetchedPage
from resume_agent.fetch.safe_http import SafeHttpClient, SafeResponse
from resume_agent.fetch.url_guard import GuardPolicy


class NullHttp:
    async def get(self, *args: object, **kwargs: object) -> SafeResponse:
        del args, kwargs
        raise AssertionError("the guarded client must not be called here")


class FakeHttp:
    def __init__(self, response: SafeResponse) -> None:
        self._response = response
        self.calls: list[str] = []

    async def get(self, url: str, **kwargs: object) -> SafeResponse:
        del kwargs
        self.calls.append(url)
        return self._response


@dataclass
class FakeResult:
    markdown: str | None = "# Offre"
    status_code: int | None = 200


class FakeCrawler:
    instances: ClassVar[list[FakeCrawler]] = []

    def __init__(self, *, config: object, result: FakeResult) -> None:
        self.config = config
        self.result = result
        self.hooks: dict[str, object] = {}
        self.url: str | None = None
        self.run_config: object | None = None
        FakeCrawler.instances.append(self)

    @property
    def crawler_strategy(self) -> FakeCrawler:
        return self

    def set_hook(self, hook_type: str, hook: object) -> None:
        self.hooks[hook_type] = hook

    async def __aenter__(self) -> FakeCrawler:
        return self

    async def __aexit__(self, *args: object) -> None:
        del args

    async def arun(self, *, url: str, config: object) -> FakeResult:
        self.url = url
        self.run_config = config
        return self.result


def _install_crawler(monkeypatch: pytest.MonkeyPatch, result: FakeResult) -> None:
    def factory(*, config: object) -> FakeCrawler:
        return FakeCrawler(config=config, result=result)

    FakeCrawler.instances.clear()
    monkeypatch.setattr(crawl4ai_fetcher, "AsyncWebCrawler", factory)


def _fetcher() -> Crawl4AIFetcher:
    policy = GuardPolicy()
    return Crawl4AIFetcher(SafeHttpClient(policy), policy)


async def test_forbidden_url_is_refused_before_the_browser_starts(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class ExplodingCrawler:
        def __init__(self, **kwargs: object) -> None:
            del kwargs
            raise AssertionError("the browser must not start")

    monkeypatch.setattr(crawl4ai_fetcher, "AsyncWebCrawler", ExplodingCrawler)

    with pytest.raises(AppError) as excinfo:
        await _fetcher().fetch("http://169.254.169.254/latest/meta-data/")

    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED


async def test_localhost_is_refused_before_the_browser_starts(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class ExplodingCrawler:
        def __init__(self, **kwargs: object) -> None:
            del kwargs
            raise AssertionError("the browser must not start")

    monkeypatch.setattr(crawl4ai_fetcher, "AsyncWebCrawler", ExplodingCrawler)

    with pytest.raises(AppError) as excinfo:
        await _fetcher().fetch("http://127.0.0.1:8080/offre")

    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED


async def test_a_non_http_scheme_is_refused_before_the_browser_starts(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class ExplodingCrawler:
        def __init__(self, **kwargs: object) -> None:
            del kwargs
            raise AssertionError("the browser must not start")

    monkeypatch.setattr(crawl4ai_fetcher, "AsyncWebCrawler", ExplodingCrawler)

    with pytest.raises(AppError) as excinfo:
        await _fetcher().fetch("file:///etc/passwd")

    assert excinfo.value.code is ErrorCode.URL_SCHEME_NOT_ALLOWED


async def test_the_hook_installs_the_guard_on_the_page_context() -> None:
    installed: dict[str, object] = {}

    class Context:
        async def route(self, pattern: str, handler: object) -> None:
            installed["pattern"] = pattern
            installed["handler"] = handler

    guard = BrowserEgressGuard(NullHttp())
    hook = crawl4ai_fetcher._install_guard(guard)

    await hook(object(), Context())

    assert installed["pattern"] == "**/*"
    assert installed["handler"] == guard.handle


async def test_the_hook_reports_missing_route_support() -> None:
    guard = BrowserEgressGuard(NullHttp())
    hook = crawl4ai_fetcher._install_guard(guard)

    with pytest.raises(crawl4ai_fetcher._RoutingUnsupported):
        await hook(object(), object())

    assert guard.routing_unsupported is True


async def test_the_hook_reports_a_non_callable_route() -> None:
    class Context:
        route = "not callable"

    hook = crawl4ai_fetcher._install_guard(BrowserEgressGuard(NullHttp()))

    with pytest.raises(crawl4ai_fetcher._RoutingUnsupported):
        await hook(object(), Context())


async def test_the_hook_reports_an_unsupported_route_call() -> None:
    class Context:
        async def route(self, pattern: str, handler: object) -> None:
            del pattern, handler
            raise NotImplementedError

    hook = crawl4ai_fetcher._install_guard(BrowserEgressGuard(NullHttp()))

    with pytest.raises(crawl4ai_fetcher._RoutingUnsupported):
        await hook(object(), Context())


async def test_crawl_returns_the_markdown_and_the_final_url(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _install_crawler(monkeypatch, FakeResult())
    guard = BrowserEgressGuard(NullHttp())
    guard.document_url = "http://example.test/final"

    page = await _fetcher()._crawl("http://example.test/start", guard)

    assert page == FetchedPage(url="http://example.test/final", markdown="# Offre")
    crawler = FakeCrawler.instances[0]
    assert crawler.url == "http://example.test/start"
    assert "on_page_context_created" in crawler.hooks


async def test_crawl_falls_back_to_the_requested_url_when_no_final_url_is_known(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _install_crawler(monkeypatch, FakeResult())
    guard = BrowserEgressGuard(NullHttp())

    page = await _fetcher()._crawl("http://example.test/start", guard)

    assert page.url == "http://example.test/start"


async def test_an_http_error_status_is_fetch_empty(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _install_crawler(monkeypatch, FakeResult(status_code=404))

    with pytest.raises(AppError) as excinfo:
        await _fetcher()._crawl("http://example.test/", BrowserEgressGuard(NullHttp()))

    assert excinfo.value.code is ErrorCode.FETCH_EMPTY


async def test_empty_markdown_is_fetch_empty(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _install_crawler(monkeypatch, FakeResult(markdown="   \n"))

    with pytest.raises(AppError) as excinfo:
        await _fetcher()._crawl("http://example.test/", BrowserEgressGuard(NullHttp()))

    assert excinfo.value.code is ErrorCode.FETCH_EMPTY


async def test_a_missing_markdown_is_fetch_empty(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _install_crawler(monkeypatch, FakeResult(markdown=None))

    with pytest.raises(AppError) as excinfo:
        await _fetcher()._crawl("http://example.test/", BrowserEgressGuard(NullHttp()))

    assert excinfo.value.code is ErrorCode.FETCH_EMPTY


async def test_a_document_error_is_raised(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    _install_crawler(monkeypatch, FakeResult())
    guard = BrowserEgressGuard(NullHttp())
    guard.document_error = AppError(ErrorCode.URL_HOST_NOT_ALLOWED)

    with pytest.raises(AppError) as excinfo:
        await _fetcher()._crawl("http://example.test/", guard)

    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED


async def test_a_library_failure_keeps_the_guard_document_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FailingCrawler(FakeCrawler):
        async def arun(self, *, url: str, config: object) -> FakeResult:
            del url, config
            raise RuntimeError("the browser failed")

    def factory(*, config: object) -> FailingCrawler:
        return FailingCrawler(config=config, result=FakeResult())

    monkeypatch.setattr(crawl4ai_fetcher, "AsyncWebCrawler", factory)
    guard = BrowserEgressGuard(NullHttp())
    guard.document_error = AppError(ErrorCode.FETCH_TIMEOUT)

    with pytest.raises(AppError) as excinfo:
        await _fetcher()._crawl("http://example.test/", guard)

    assert excinfo.value.code is ErrorCode.FETCH_TIMEOUT


async def test_a_library_failure_without_a_document_error_is_re_raised(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FailingCrawler(FakeCrawler):
        async def arun(self, *, url: str, config: object) -> FakeResult:
            del url, config
            raise RuntimeError("the browser failed")

    def factory(*, config: object) -> FailingCrawler:
        return FailingCrawler(config=config, result=FakeResult())

    monkeypatch.setattr(crawl4ai_fetcher, "AsyncWebCrawler", factory)

    with pytest.raises(RuntimeError):
        await _fetcher()._crawl("http://example.test/", BrowserEgressGuard(NullHttp()))


async def test_fetch_falls_back_to_raw_html_when_routing_is_unsupported(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def unsupported(
        self: Crawl4AIFetcher, url: str, guard: BrowserEgressGuard
    ) -> FetchedPage:
        del self, url, guard
        raise crawl4ai_fetcher._RoutingUnsupported

    monkeypatch.setattr(Crawl4AIFetcher, "_crawl", unsupported)
    _install_crawler(monkeypatch, FakeResult(markdown="# Fallback"))
    response = SafeResponse(
        url="http://93.184.216.34/final",
        status=200,
        headers={"content-type": "text/html; charset=utf-8"},
        body=b"<html><body><h1>Fallback</h1></body></html>",
        redirects=0,
    )
    http = FakeHttp(response)
    fetcher = Crawl4AIFetcher(http, GuardPolicy())

    page = await fetcher.fetch("http://93.184.216.34/offre")

    assert page == FetchedPage(url="http://93.184.216.34/final", markdown="# Fallback")
    assert http.calls == ["http://93.184.216.34/offre"]
    assert FakeCrawler.instances[0].url.startswith("raw:")


async def test_fetch_falls_back_when_arun_swallows_the_routing_failure(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Crawl4AI catches hook exceptions, so the fallback must use the guard flag."""

    class SwallowingCrawler(FakeCrawler):
        async def arun(self, *, url: str, config: object) -> FakeResult:
            self.url = url
            self.run_config = config
            hook = self.hooks.get("on_page_context_created")
            if hook is not None:
                try:
                    await hook(object(), object())
                except crawl4ai_fetcher._RoutingUnsupported:
                    return self.result
            return self.result

    results = [FakeResult(markdown=None), FakeResult(markdown="# Fallback")]

    def factory(*, config: object) -> SwallowingCrawler:
        return SwallowingCrawler(config=config, result=results.pop(0))

    FakeCrawler.instances.clear()
    monkeypatch.setattr(crawl4ai_fetcher, "AsyncWebCrawler", factory)
    response = SafeResponse(
        url="http://93.184.216.34/final",
        status=200,
        headers={"content-type": "text/html; charset=utf-8"},
        body=b"<html><body><h1>Fallback</h1></body></html>",
        redirects=0,
    )
    http = FakeHttp(response)

    page = await Crawl4AIFetcher(http, GuardPolicy()).fetch("http://93.184.216.34/offre")

    assert page == FetchedPage(url="http://93.184.216.34/final", markdown="# Fallback")
    assert http.calls == ["http://93.184.216.34/offre"]
    assert len(FakeCrawler.instances) == 2
    assert FakeCrawler.instances[1].url.startswith("raw:")


async def test_a_listening_black_hole_proxy_port_fails_closed(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def handler(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
        del reader
        writer.close()
        await writer.wait_closed()

    server = await asyncio.start_server(handler, "127.0.0.1", 0)
    port = server.sockets[0].getsockname()[1]

    class ExplodingCrawler:
        def __init__(self, **kwargs: object) -> None:
            del kwargs
            raise AssertionError("the browser must not start when the proxy port is open")

    monkeypatch.setattr(crawl4ai_fetcher, "BLACK_HOLE_PORT", port)
    monkeypatch.setattr(crawl4ai_fetcher, "AsyncWebCrawler", ExplodingCrawler)
    try:
        with pytest.raises(AppError) as excinfo:
            await _fetcher().fetch("http://93.184.216.34/offre")
    finally:
        server.close()
        await server.wait_closed()

    assert excinfo.value.code is ErrorCode.FETCH_UNREACHABLE


def test_the_browser_disables_non_proxied_webrtc_udp() -> None:
    assert (
        "--force-webrtc-ip-handling-policy=disable_non_proxied_udp"
        in crawl4ai_fetcher._browser_config().extra_args
    )


async def test_the_raw_fallback_refuses_an_http_error_status(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    async def unsupported(
        self: Crawl4AIFetcher, url: str, guard: BrowserEgressGuard
    ) -> FetchedPage:
        del self, url, guard
        raise crawl4ai_fetcher._RoutingUnsupported

    monkeypatch.setattr(Crawl4AIFetcher, "_crawl", unsupported)
    _install_crawler(monkeypatch, FakeResult())
    response = SafeResponse(
        url="http://93.184.216.34/offre",
        status=404,
        headers={"content-type": "text/html"},
        body=b"not found",
        redirects=0,
    )

    with pytest.raises(AppError) as excinfo:
        await Crawl4AIFetcher(FakeHttp(response), GuardPolicy()).fetch("http://93.184.216.34/offre")

    assert excinfo.value.code is ErrorCode.FETCH_EMPTY


def test_decode_html_uses_the_declared_charset() -> None:
    response = SafeResponse(
        url="http://example.test/",
        status=200,
        headers={"content-type": "text/html; charset=iso-8859-1"},
        body="é".encode("iso-8859-1"),
        redirects=0,
    )

    assert crawl4ai_fetcher._decode_html(response) == "é"


def test_decode_html_falls_back_to_utf8_for_an_unknown_charset() -> None:
    response = SafeResponse(
        url="http://example.test/",
        status=200,
        headers={"content-type": "text/html; charset=unknown-charset"},
        body="é".encode(),
        redirects=0,
    )

    assert crawl4ai_fetcher._decode_html(response) == "é"


def test_the_base_href_is_prepended_when_there_is_no_head() -> None:
    response = SafeResponse(
        url="http://example.test/nested/final",
        status=200,
        headers={"content-type": "text/html; charset=iso-8859-1"},
        body="<p>é</p>".encode("iso-8859-1"),
        redirects=1,
    )

    body = crawl4ai_fetcher._with_base_href(response)

    assert body.startswith(b'<base href="http://example.test/nested/final"><p>')
    assert body.decode("iso-8859-1").endswith("é</p>")
