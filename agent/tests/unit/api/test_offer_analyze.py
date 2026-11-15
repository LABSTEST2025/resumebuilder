"""``POST /offer/analyze``: envelope, statuses and camelCase contract (architecture §4.4)."""

from __future__ import annotations

import json
from typing import Any, Literal

import pytest
from fastapi.testclient import TestClient
from langchain_core.language_models import BaseChatModel
from starlette.requests import Request

from resume_agent.api.app import (
    MAX_ANALYZE_BODY_BYTES,
    _read_limited_body,
    create_app,
)
from resume_agent.config import Settings
from resume_agent.domain.errors import AppError, ErrorCode, http_status
from resume_agent.fetch.ports import FetchedPage, OfferFetcher
from resume_agent.llm.factory import UnconfiguredChatModel
from resume_agent.llm.fake import FakeChatModel
from tests.fakes import FakeFetcher

FETCHER_ERROR_CODES = [
    ErrorCode.URL_SCHEME_NOT_ALLOWED,
    ErrorCode.URL_HOST_NOT_ALLOWED,
    ErrorCode.FETCH_UNREACHABLE,
    ErrorCode.FETCH_TIMEOUT,
    ErrorCode.FETCH_TOO_LARGE,
    ErrorCode.FETCH_EMPTY,
]


def _client(
    settings: Settings,
    *,
    fetcher: OfferFetcher | None = None,
    model: BaseChatModel | None = None,
    raise_server_exceptions: bool = True,
) -> TestClient:
    app = create_app(
        settings,
        model=model if model is not None else FakeChatModel(),
        fetcher=fetcher if fetcher is not None else FakeFetcher(),
    )
    return TestClient(
        app,
        base_url="http://127.0.0.1:8123",
        raise_server_exceptions=raise_server_exceptions,
    )


def _url_payload(url: str, cv: dict[str, Any]) -> dict[str, Any]:
    return {"source": {"kind": "url", "url": url}, "cv": cv}


def _text_payload(text: str, cv: dict[str, Any]) -> dict[str, Any]:
    return {"source": {"kind": "text", "text": text}, "cv": cv}


def test_a_url_analysis_returns_a_camel_case_offer_matching_the_ts_shape(
    settings: Settings,
    cv_full_data: dict[str, Any],
    offer_demo_url: str,
    offer_demo_text: str,
    expectations_data: dict[str, Any],
) -> None:
    fetcher = FakeFetcher(
        pages={offer_demo_url: FetchedPage(url=offer_demo_url, markdown=offer_demo_text)}
    )

    response = _client(settings, fetcher=fetcher).post(
        "/offer/analyze", json=_url_payload(offer_demo_url, cv_full_data)
    )

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"offer"}
    offer = body["offer"]
    assert set(offer) == {
        "id",
        "source",
        "analyzedAt",
        "content",
        "truncated",
        "cvWasEmpty",
        "keyPoints",
    }
    assert offer["source"] == {"kind": "url", "url": offer_demo_url}
    assert offer["content"] == offer_demo_text
    assert offer["truncated"] is False
    assert offer["cvWasEmpty"] is False
    assert set(offer["keyPoints"]) == {
        "jobTitle",
        "company",
        "location",
        "contractType",
        "missions",
        "requiredSkills",
        "preferredSkills",
        "keywords",
        "cvHighlights",
    }
    assert offer["keyPoints"] == expectations_data["offerDemo"]
    assert "cv_was_empty" not in response.text
    assert "key_points" not in response.text


def test_pasted_text_uses_the_same_pipeline(
    settings: Settings,
    cv_full_data: dict[str, Any],
    offer_demo_text: str,
    expectations_data: dict[str, Any],
) -> None:
    response = _client(settings).post(
        "/offer/analyze", json=_text_payload(offer_demo_text, cv_full_data)
    )

    assert response.status_code == 200
    offer = response.json()["offer"]
    assert offer["source"] == {"kind": "text"}
    assert offer["keyPoints"] == expectations_data["offerDemo"]


def test_the_analyzed_offer_carries_the_empty_cv_flag(
    settings: Settings,
    cv_empty_data: dict[str, Any],
    offer_demo_text: str,
) -> None:
    response = _client(settings).post(
        "/offer/analyze", json=_text_payload(offer_demo_text, cv_empty_data)
    )

    assert response.status_code == 200
    assert response.json()["offer"]["cvWasEmpty"] is True


@pytest.mark.parametrize("content_type", ["text/plain", "application/x-www-form-urlencoded", ""])
def test_a_non_json_content_type_is_refused_with_415(
    settings: Settings,
    cv_full_data: dict[str, Any],
    offer_demo_text: str,
    content_type: str,
) -> None:
    headers = {"content-type": content_type} if content_type else {}
    response = _client(settings).post(
        "/offer/analyze",
        content=b"{}",
        headers=headers,
    )

    assert response.status_code == 415
    assert response.json() == {"error": {"code": "invalid_request"}}


def test_an_invalid_body_is_a_400_invalid_request(
    settings: Settings, cv_full_data: dict[str, Any]
) -> None:
    response = _client(settings).post(
        "/offer/analyze",
        json={"source": {"kind": "text", "text": "Une offre"}},
    )

    assert response.status_code == 400
    assert response.json() == {"error": {"code": "invalid_request"}}


def test_unreadable_json_is_a_400_invalid_request(settings: Settings) -> None:
    response = _client(settings).post(
        "/offer/analyze",
        content=b"{not json",
        headers={"content-type": "application/json"},
    )

    assert response.status_code == 400
    assert response.json() == {"error": {"code": "invalid_request"}}


def test_blank_text_is_a_400_text_empty(settings: Settings, cv_full_data: dict[str, Any]) -> None:
    response = _client(settings).post("/offer/analyze", json=_text_payload("   \n", cv_full_data))

    assert response.status_code == 400
    assert response.json() == {"error": {"code": "text_empty"}}


def test_text_above_the_bound_is_a_400_text_too_long(
    settings: Settings, cv_full_data: dict[str, Any]
) -> None:
    response = _client(settings).post(
        "/offer/analyze", json=_text_payload("x" * 50_001, cv_full_data)
    )

    assert response.status_code == 400
    assert response.json() == {"error": {"code": "text_too_long"}}


def _declared_length_request(content_length: int, receive: Any) -> Request:
    return Request(
        {
            "type": "http",
            "method": "POST",
            "path": "/offer/analyze",
            "headers": [(b"content-length", str(content_length).encode())],
        },
        receive,
    )


async def test_a_declared_length_above_the_cap_is_refused_without_reading() -> None:
    read_attempted = False

    async def receive() -> dict[str, Any]:
        nonlocal read_attempted
        read_attempted = True
        return {"type": "http.request", "body": b"{}", "more_body": False}

    request = _declared_length_request(MAX_ANALYZE_BODY_BYTES + 1, receive)

    with pytest.raises(AppError) as excinfo:
        await _read_limited_body(request)

    assert excinfo.value.code is ErrorCode.INVALID_REQUEST
    assert read_attempted is False


async def test_a_streamed_body_growing_past_the_cap_is_refused() -> None:
    chunks = [
        b'{"source":{"kind":"text","text":"',
        b"x" * (MAX_ANALYZE_BODY_BYTES + 1),
        b'"}}',
    ]

    async def receive() -> dict[str, Any]:
        body = chunks.pop(0)
        return {"type": "http.request", "body": body, "more_body": bool(chunks)}

    request = Request(
        {
            "type": "http",
            "method": "POST",
            "path": "/offer/analyze",
            "headers": [(b"content-type", b"application/json")],
        },
        receive,
    )

    with pytest.raises(AppError) as excinfo:
        await _read_limited_body(request)

    assert excinfo.value.code is ErrorCode.INVALID_REQUEST


def test_an_oversized_body_is_a_400_without_being_parsed(
    settings: Settings,
    cv_full_data: dict[str, Any],
    offer_demo_url: str,
) -> None:
    payload = json.dumps(_url_payload(offer_demo_url, cv_full_data)).encode()
    padded = payload + b" " * (MAX_ANALYZE_BODY_BYTES + 1 - len(payload))
    fetcher = FakeFetcher(
        pages={offer_demo_url: FetchedPage(url=offer_demo_url, markdown="Une offre")}
    )

    response = _client(settings, fetcher=fetcher).post(
        "/offer/analyze",
        content=padded,
        headers={"content-type": "application/json"},
    )

    assert response.status_code == 400
    assert response.json() == {"error": {"code": "invalid_request"}}
    assert fetcher.calls == []


@pytest.mark.parametrize(
    ("code", "status"),
    [(code, http_status(code)) for code in FETCHER_ERROR_CODES],
)
def test_fetcher_error_codes_are_mapped_to_the_architecture_statuses(
    code: ErrorCode,
    status: int,
    settings: Settings,
    cv_full_data: dict[str, Any],
    offer_demo_url: str,
) -> None:
    fetcher = FakeFetcher(error=AppError(code))

    response = _client(settings, fetcher=fetcher).post(
        "/offer/analyze", json=_url_payload(offer_demo_url, cv_full_data)
    )

    assert response.status_code == status
    assert response.json() == {"error": {"code": code.value}}


def test_a_missing_key_is_a_503_model_not_configured(
    settings: Settings, cv_full_data: dict[str, Any], offer_demo_text: str
) -> None:
    response = _client(settings, model=UnconfiguredChatModel()).post(
        "/offer/analyze", json=_text_payload(offer_demo_text, cv_full_data)
    )

    assert response.status_code == 503
    assert response.json() == {"error": {"code": "model_not_configured"}}


def test_an_unexpected_exception_is_a_500_internal_without_its_message(
    settings: Settings, cv_full_data: dict[str, Any], offer_demo_url: str
) -> None:
    class ExplodingFetcher:
        name: Literal["fake"] = "fake"

        async def fetch(self, url: str) -> FetchedPage:
            del url
            raise RuntimeError("boom-should-not-leak")

    response = _client(
        settings,
        fetcher=ExplodingFetcher(),
        raise_server_exceptions=False,
    ).post("/offer/analyze", json=_url_payload(offer_demo_url, cv_full_data))

    assert response.status_code == 500
    assert response.json() == {"error": {"code": "internal"}}
    assert "boom-should-not-leak" not in response.text


def test_a_foreign_host_is_forbidden_before_analysis(
    settings: Settings, cv_full_data: dict[str, Any], offer_demo_text: str
) -> None:
    """A DNS-rebinding page is same-origin with its own hostname (finding #109)."""
    response = _client(settings).post(
        "/offer/analyze",
        json=_text_payload(offer_demo_text, cv_full_data),
        headers={
            "host": "attacker.example:8123",
            "origin": "http://attacker.example:8123",
        },
    )

    assert response.status_code == 403
    assert response.json() == {"error": {"code": "forbidden"}}


def test_a_foreign_origin_is_forbidden_even_with_a_loopback_host(
    settings: Settings, cv_full_data: dict[str, Any], offer_demo_text: str
) -> None:
    response = _client(settings).post(
        "/offer/analyze",
        json=_text_payload(offer_demo_text, cv_full_data),
        headers={"host": "127.0.0.1:8123", "origin": "http://attacker.example:8123"},
    )

    assert response.status_code == 403
    assert response.json() == {"error": {"code": "forbidden"}}


def test_a_loopback_host_without_origin_is_allowed(
    settings: Settings, cv_full_data: dict[str, Any], offer_demo_text: str
) -> None:
    response = _client(settings).post(
        "/offer/analyze",
        json=_text_payload(offer_demo_text, cv_full_data),
        headers={"host": "127.0.0.1:8123"},
    )

    assert response.status_code == 200
    assert "offer" in response.json()
