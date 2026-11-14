"""Integration: real Chromium, local HTTP server and the browser egress guard (NFR6)."""

from __future__ import annotations

import threading
from collections.abc import Iterator
from dataclasses import dataclass, field
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.fetch import crawl4ai_fetcher
from resume_agent.fetch.crawl4ai_fetcher import Crawl4AIFetcher
from resume_agent.fetch.safe_http import SafeHttpClient
from resume_agent.fetch.url_guard import GuardPolicy

pytestmark = pytest.mark.integration


@dataclass
class FixtureServer:
    base_url: str = ""
    requests: list[str] = field(default_factory=list)
    routes: dict[str, tuple[int, dict[str, str], bytes]] = field(default_factory=dict)


@pytest.fixture
def fixture_server() -> Iterator[FixtureServer]:
    state = FixtureServer()

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            state.requests.append(self.path)
            status, headers, body = state.routes.get(
                self.path, (404, {"Content-Type": "text/plain"}, b"not found")
            )
            self.send_response(status)
            for name, value in headers.items():
                self.send_header(name, value)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *args: object) -> None:
            del args

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    state.base_url = f"http://127.0.0.1:{server.server_address[1]}"
    try:
        yield state
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)


def _fetcher(allow_localhost: bool) -> Crawl4AIFetcher:
    policy = GuardPolicy(allow_localhost=allow_localhost)
    return Crawl4AIFetcher(SafeHttpClient(policy), policy)


def _page(body: str) -> tuple[int, dict[str, str], bytes]:
    return (
        200,
        {"Content-Type": "text/html; charset=utf-8"},
        body.encode("utf-8"),
    )


async def test_a_local_page_is_fetched_when_the_option_is_enabled(
    fixture_server: FixtureServer,
) -> None:
    fixture_server.routes["/offre"] = _page(
        "<html><body><h1>Developpeur full-stack</h1><p>Missions : React, Python</p></body></html>"
    )

    page = await _fetcher(allow_localhost=True).fetch(f"{fixture_server.base_url}/offre")

    assert "Developpeur full-stack" in page.markdown
    assert "React, Python" in page.markdown
    assert page.url == f"{fixture_server.base_url}/offre"
    assert fixture_server.requests == ["/offre"]


async def test_a_redirect_to_link_local_is_refused(
    fixture_server: FixtureServer,
) -> None:
    fixture_server.routes["/redirect"] = (
        302,
        {"Location": "http://169.254.169.254/latest/meta-data/"},
        b"",
    )

    with pytest.raises(AppError) as excinfo:
        await _fetcher(allow_localhost=True).fetch(f"{fixture_server.base_url}/redirect")

    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED
    assert fixture_server.requests == ["/redirect"]


async def test_a_private_subresource_is_never_emitted(
    fixture_server: FixtureServer, monkeypatch: pytest.MonkeyPatch
) -> None:
    fixture_server.routes["/offre"] = _page(
        "<html><head>"
        '<link rel="stylesheet" href="http://169.254.169.254/evil.css">'
        "</head><body><h1>Offre locale</h1></body></html>"
    )
    guards: list[crawl4ai_fetcher.BrowserEgressGuard] = []
    original_guard = crawl4ai_fetcher.BrowserEgressGuard

    class SpyGuard(original_guard):
        def __init__(self, *args: object, **kwargs: object) -> None:
            super().__init__(*args, **kwargs)
            guards.append(self)

    monkeypatch.setattr(crawl4ai_fetcher, "BrowserEgressGuard", SpyGuard)

    page = await _fetcher(allow_localhost=True).fetch(f"{fixture_server.base_url}/offre")

    assert "Offre locale" in page.markdown
    assert fixture_server.requests == ["/offre"]
    blocked = {url for guard in guards for url in guard.blocked}
    assert "http://169.254.169.254/evil.css" in blocked


async def test_loopback_is_refused_without_the_option(
    fixture_server: FixtureServer,
) -> None:
    fixture_server.routes["/offre"] = _page("<html><body><h1>Offre</h1></body></html>")

    with pytest.raises(AppError) as excinfo:
        await _fetcher(allow_localhost=False).fetch(f"{fixture_server.base_url}/offre")

    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED
    assert fixture_server.requests == []


async def test_link_local_is_refused_even_with_the_option(
    fixture_server: FixtureServer,
) -> None:
    with pytest.raises(AppError) as excinfo:
        await _fetcher(allow_localhost=True).fetch("http://169.254.169.254/latest/meta-data/")

    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED
    assert fixture_server.requests == []
