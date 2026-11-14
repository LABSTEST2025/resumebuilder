"""Unit tests for the Firecrawl fetcher (FR14, CA7, NFR4)."""

from __future__ import annotations

import json

import httpx
import pytest
from pydantic import SecretStr

from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.fetch.firecrawl_fetcher import (
    FIRECRAWL_SCRAPE_URL,
    FirecrawlFetcher,
)
from resume_agent.fetch.ports import FetchedPage

PUBLIC_URL = "https://93.184.216.34/offre"


def _fetcher(client: httpx.AsyncClient) -> FirecrawlFetcher:
    return FirecrawlFetcher(SecretStr("test-key"), client=client)


async def test_the_request_contains_only_the_documented_fields() -> None:
    captured: dict[str, httpx.Request] = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["request"] = request
        return httpx.Response(
            200,
            json={
                "success": True,
                "data": {
                    "markdown": "# Offre",
                    "metadata": {"sourceURL": PUBLIC_URL},
                },
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        page = await _fetcher(client).fetch(PUBLIC_URL)

    request = captured["request"]
    assert request.method == "POST"
    assert str(request.url) == FIRECRAWL_SCRAPE_URL
    assert request.headers["authorization"] == "Bearer test-key"
    body = json.loads(request.content)
    assert body == {
        "url": PUBLIC_URL,
        "formats": ["markdown"],
        "onlyMainContent": True,
        "timeout": 20000,
    }
    assert page == FetchedPage(url=PUBLIC_URL, markdown="# Offre")


async def test_the_metadata_url_is_used_as_the_final_url() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        del request
        return httpx.Response(
            200,
            json={
                "success": True,
                "data": {
                    "markdown": "contenu",
                    "metadata": {"sourceURL": "https://93.184.216.34/final"},
                },
            },
        )

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        page = await _fetcher(client).fetch(PUBLIC_URL)

    assert page.url == "https://93.184.216.34/final"


@pytest.mark.parametrize(
    ("status", "expected"),
    [
        (400, ErrorCode.FETCH_EMPTY),
        (401, ErrorCode.FETCH_EMPTY),
        (403, ErrorCode.FETCH_EMPTY),
        (404, ErrorCode.FETCH_EMPTY),
        (408, ErrorCode.FETCH_TIMEOUT),
        (429, ErrorCode.FETCH_UNREACHABLE),
        (500, ErrorCode.FETCH_UNREACHABLE),
        (502, ErrorCode.FETCH_UNREACHABLE),
        (504, ErrorCode.FETCH_TIMEOUT),
    ],
)
async def test_http_statuses_map_to_error_codes(status: int, expected: ErrorCode) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        del request
        return httpx.Response(status, json={"success": False})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(AppError) as excinfo:
            await _fetcher(client).fetch(PUBLIC_URL)

    assert excinfo.value.code is expected


@pytest.mark.parametrize(
    "payload",
    [
        b"not json",
        b"[]",
        b'{"success": false}',
        b'{"success": true}',
        b'{"success": true, "data": {}}',
        b'{"success": true, "data": {"markdown": "   "}}',
    ],
)
async def test_unusable_payloads_are_fetch_empty(payload: bytes) -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        del request
        return httpx.Response(200, content=payload)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(AppError) as excinfo:
            await _fetcher(client).fetch(PUBLIC_URL)

    assert excinfo.value.code is ErrorCode.FETCH_EMPTY


async def test_a_timeout_is_fetch_timeout() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("too slow", request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(AppError) as excinfo:
            await _fetcher(client).fetch(PUBLIC_URL)

    assert excinfo.value.code is ErrorCode.FETCH_TIMEOUT


async def test_a_network_error_is_fetch_unreachable() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError("boom", request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(AppError) as excinfo:
            await _fetcher(client).fetch(PUBLIC_URL)

    assert excinfo.value.code is ErrorCode.FETCH_UNREACHABLE


async def test_a_response_over_five_megabytes_is_too_large() -> None:
    body = b"x" * (5 * 1024 * 1024 + 1)

    def handler(request: httpx.Request) -> httpx.Response:
        del request
        return httpx.Response(200, content=body)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(AppError) as excinfo:
            await _fetcher(client).fetch(PUBLIC_URL)

    assert excinfo.value.code is ErrorCode.FETCH_TOO_LARGE


async def test_the_key_never_appears_in_the_raised_exception() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ConnectError(f"failed with {request.headers['authorization']}", request=request)

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(AppError) as excinfo:
            await _fetcher(client).fetch(PUBLIC_URL)

    error = excinfo.value
    assert "test-key" not in str(error)
    assert "test-key" not in repr(error)
    assert error.__cause__ is None
    assert error.__suppress_context__ is True


async def test_localhost_is_refused_before_any_http_call() -> None:
    called = False

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal called
        called = True
        del request
        return httpx.Response(200, json={"success": True})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(AppError) as excinfo:
            await _fetcher(client).fetch("http://127.0.0.1/offre")

    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED
    assert called is False


async def test_link_local_is_refused_before_any_http_call() -> None:
    called = False

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal called
        called = True
        del request
        return httpx.Response(200, json={"success": True})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(AppError) as excinfo:
            await _fetcher(client).fetch("http://169.254.169.254/latest/meta-data/")

    assert excinfo.value.code is ErrorCode.URL_HOST_NOT_ALLOWED
    assert called is False


async def test_a_non_http_scheme_is_refused_before_any_http_call() -> None:
    called = False

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal called
        called = True
        del request
        return httpx.Response(200, json={"success": True})

    async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
        with pytest.raises(AppError) as excinfo:
            await _fetcher(client).fetch("ftp://93.184.216.34/offre")

    assert excinfo.value.code is ErrorCode.URL_SCHEME_NOT_ALLOWED
    assert called is False
