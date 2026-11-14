"""Unit tests for the Crawl4AI browser egress guard (NFR4, NFR6)."""

from __future__ import annotations

from dataclasses import dataclass, field

import pytest

from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.fetch.crawl4ai_fetcher import BrowserEgressGuard
from resume_agent.fetch.safe_http import ByteBudget, SafeResponse


@dataclass
class FakeRequest:
    url: str
    resource_type: str
    headers: dict[str, str] = field(default_factory=dict)


class FakeRoute:
    def __init__(self, request: FakeRequest) -> None:
        self.request = request
        self.fulfilled: tuple[int, dict[str, str], bytes] | None = None
        self.aborted = False

    async def fulfill(
        self,
        *,
        status: int = 200,
        headers: dict[str, str] | None = None,
        body: bytes | None = None,
    ) -> None:
        self.fulfilled = (status, dict(headers or {}), body or b"")

    async def abort(self, error_code: str | None = None) -> None:
        del error_code
        self.aborted = True


class FakeHttp:
    def __init__(
        self,
        responses: dict[str, SafeResponse] | None = None,
        *,
        error: AppError | None = None,
        consume: int | None = None,
    ) -> None:
        self._responses = responses or {}
        self._error = error
        self._consume = consume
        self.calls: list[tuple[str, dict[str, str], ByteBudget | None]] = []

    async def get(
        self,
        url: str,
        *,
        headers: dict[str, str] | None = None,
        budget: ByteBudget | None = None,
    ) -> SafeResponse:
        self.calls.append((url, dict(headers or {}), budget))
        if self._consume is not None and budget is not None:
            budget.consume(self._consume)
        if self._error is not None:
            raise self._error
        return self._responses[url]


def _response(url: str, body: bytes = b"body") -> SafeResponse:
    return SafeResponse(
        url=url,
        status=200,
        headers={"content-type": "text/html", "content-length": str(len(body))},
        body=body,
        redirects=0,
    )


@pytest.mark.parametrize("resource_type", ["document", "script", "stylesheet", "xhr", "fetch"])
async def test_allowed_resource_types_are_fulfilled(resource_type: str) -> None:
    url = f"http://example.test/{resource_type}"
    http = FakeHttp({url: _response(url)})
    guard = BrowserEgressGuard(http)
    route = FakeRoute(FakeRequest(url, resource_type))

    await guard.handle(route)

    assert route.aborted is False
    assert route.fulfilled == (
        200,
        {"content-type": "text/html"},
        b"body",
    )


@pytest.mark.parametrize("resource_type", ["image", "media", "font", "websocket", "other"])
async def test_other_resource_types_are_aborted(resource_type: str) -> None:
    url = f"http://example.test/{resource_type}"
    http = FakeHttp()
    guard = BrowserEgressGuard(http)
    route = FakeRoute(FakeRequest(url, resource_type))

    await guard.handle(route)

    assert route.aborted is True
    assert route.fulfilled is None
    assert http.calls == []
    assert guard.blocked == [url]


async def test_the_main_document_status_and_final_url_are_recorded() -> None:
    requested = "http://example.test/start"
    final = "http://example.test/final"
    http = FakeHttp({requested: _response(final)})
    guard = BrowserEgressGuard(http)

    await guard.handle(FakeRoute(FakeRequest(requested, "document")))

    assert guard.document_url == final
    assert guard.document_status == 200
    assert guard.document_error is None


async def test_a_redirected_main_document_is_pinned_to_the_final_url() -> None:
    requested = "http://example.test/start"
    final = "http://example.test/nested/final"
    body = b"<html><head><title>Offre</title></head><body>Offre</body></html>"
    http = FakeHttp(
        {
            requested: SafeResponse(
                url=final,
                status=200,
                headers={"content-type": "text/html"},
                body=body,
                redirects=1,
            )
        }
    )
    guard = BrowserEgressGuard(http)
    route = FakeRoute(FakeRequest(requested, "document"))

    await guard.handle(route)

    assert route.aborted is False
    assert route.fulfilled is not None
    status, headers, fulfilled = route.fulfilled
    assert status == 200
    assert headers == {"content-type": "text/html"}
    assert fulfilled.startswith(b'<html><head><base href="http://example.test/nested/final">')
    assert guard.document_url == final
    assert guard.document_status == 200


async def test_a_redirected_non_html_document_is_not_modified() -> None:
    requested = "http://example.test/start"
    final = "http://example.test/final.pdf"
    body = b"%PDF-1.7"
    http = FakeHttp(
        {
            requested: SafeResponse(
                url=final,
                status=200,
                headers={"content-type": "application/pdf"},
                body=body,
                redirects=1,
            )
        }
    )
    guard = BrowserEgressGuard(http)
    route = FakeRoute(FakeRequest(requested, "document"))

    await guard.handle(route)

    assert route.fulfilled == (200, {"content-type": "application/pdf"}, body)


async def test_a_document_error_is_kept_and_the_request_aborted() -> None:
    url = "http://169.254.169.254/"
    error = AppError(ErrorCode.URL_HOST_NOT_ALLOWED)
    guard = BrowserEgressGuard(FakeHttp(error=error))
    route = FakeRoute(FakeRequest(url, "document"))

    await guard.handle(route)

    assert route.aborted is True
    assert guard.document_error is error
    assert guard.blocked == [url]


async def test_a_subresource_error_is_aborted_without_a_document_error() -> None:
    url = "http://169.254.169.254/evil.js"
    error = AppError(ErrorCode.URL_HOST_NOT_ALLOWED)
    guard = BrowserEgressGuard(FakeHttp(error=error))
    route = FakeRoute(FakeRequest(url, "script"))

    await guard.handle(route)

    assert route.aborted is True
    assert guard.document_error is None
    assert guard.blocked == [url]


async def test_request_headers_are_filtered_and_identity_encoding_is_forced() -> None:
    url = "http://example.test/script.js"
    http = FakeHttp({url: _response(url)})
    guard = BrowserEgressGuard(http)
    route = FakeRoute(
        FakeRequest(
            url,
            "script",
            {
                "accept-encoding": "gzip",
                "connection": "keep-alive",
                "content-length": "0",
                "host": "example.test",
                "x-keep": "yes",
            },
        )
    )

    await guard.handle(route)

    forwarded = http.calls[0][1]
    assert forwarded == {"x-keep": "yes", "accept-encoding": "identity"}


async def test_response_headers_are_filtered_but_content_encoding_is_kept() -> None:
    url = "http://example.test/script.js"
    http = FakeHttp(
        {
            url: SafeResponse(
                url=url,
                status=200,
                headers={
                    "content-type": "application/javascript",
                    "content-encoding": "gzip",
                    "content-length": "4",
                    "connection": "keep-alive",
                },
                body=b"body",
                redirects=0,
            )
        }
    )
    guard = BrowserEgressGuard(http)
    route = FakeRoute(FakeRequest(url, "script"))

    await guard.handle(route)

    assert route.fulfilled is not None
    assert route.fulfilled[1] == {
        "content-type": "application/javascript",
        "content-encoding": "gzip",
    }


async def test_the_document_and_subresources_use_separate_budgets() -> None:
    document_url = "http://example.test/"
    script_url = "http://example.test/app.js"
    http = FakeHttp(
        {
            document_url: _response(document_url),
            script_url: _response(script_url),
        }
    )
    guard = BrowserEgressGuard(http, document_max_bytes=5, subresource_total_bytes=9)

    await guard.handle(FakeRoute(FakeRequest(document_url, "document")))
    await guard.handle(FakeRoute(FakeRequest(script_url, "script")))

    document_budget = http.calls[0][2]
    subresource_budget = http.calls[1][2]
    assert document_budget is not None and document_budget.max_bytes == 5
    assert subresource_budget is not None and subresource_budget.max_bytes == 9
    assert document_budget is not subresource_budget


async def test_more_than_fifty_subresources_are_aborted() -> None:
    url = "http://example.test/app.js"
    http = FakeHttp({url: _response(url)})
    guard = BrowserEgressGuard(http)

    for _ in range(50):
        await guard.handle(FakeRoute(FakeRequest(url, "script")))
    blocked = FakeRoute(FakeRequest(url, "script"))
    await guard.handle(blocked)

    assert blocked.aborted is True
    assert len(http.calls) == 50
    assert guard.blocked == [url]


async def test_a_budget_error_on_the_document_is_kept() -> None:
    url = "http://example.test/"
    http = FakeHttp({url: _response(url)}, consume=6)
    guard = BrowserEgressGuard(http, document_max_bytes=5)
    route = FakeRoute(FakeRequest(url, "document"))

    await guard.handle(route)

    assert route.aborted is True
    assert guard.document_error is not None
    assert guard.document_error.code is ErrorCode.FETCH_TOO_LARGE
