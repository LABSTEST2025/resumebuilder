"""Offer analysis service: same pipeline for URL and pasted text, NFR5 bounds (FR16, FR17)."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

import pytest
from langchain_core.messages import AIMessage

from resume_agent.config import Settings
from resume_agent.domain.cv import Cv
from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.domain.offer import MAX_OFFER_CONTENT_LENGTH, KeyPoints, UrlOfferSource
from resume_agent.extraction.service import (
    AnalyzeRequest,
    AnalyzeTextSource,
    AnalyzeUrlSource,
    analyze_offer,
)
from resume_agent.fetch.ports import FetchedPage
from resume_agent.llm.factory import build_chat_model
from resume_agent.llm.fake import FakeChatModel
from tests.fakes import FakeFetcher


def _url_request(url: str, cv: Cv) -> AnalyzeRequest:
    return AnalyzeRequest(source=AnalyzeUrlSource(kind="url", url=url), cv=cv)


def _text_request(text: str, cv: Cv) -> AnalyzeRequest:
    return AnalyzeRequest(source=AnalyzeTextSource(kind="text", text=text), cv=cv)


async def test_a_url_and_the_pasted_text_of_the_same_offer_share_the_same_key_points(
    cv_full: Cv,
    offer_demo_text: str,
    offer_demo_url: str,
    key_points: KeyPoints,
) -> None:
    fetcher = FakeFetcher(
        pages={offer_demo_url: FetchedPage(url=offer_demo_url, markdown=offer_demo_text)}
    )
    model = FakeChatModel()

    url_offer = await analyze_offer(
        _url_request(offer_demo_url, cv_full), fetcher=fetcher, model=model
    )
    text_offer = await analyze_offer(
        _text_request(offer_demo_text, cv_full), fetcher=fetcher, model=model
    )

    assert url_offer.key_points == text_offer.key_points == key_points
    assert url_offer.source == UrlOfferSource(kind="url", url=offer_demo_url)
    assert url_offer.truncated is False
    assert text_offer.truncated is False


async def test_fetched_content_above_the_bound_is_truncated_at_fifty_thousand_characters(
    cv_full: Cv, offer_demo_url: str
) -> None:
    fetched = "Poste : Développeur\n" + "x" * MAX_OFFER_CONTENT_LENGTH
    fetcher = FakeFetcher(pages={offer_demo_url: FetchedPage(url=offer_demo_url, markdown=fetched)})

    offer = await analyze_offer(
        _url_request(offer_demo_url, cv_full), fetcher=fetcher, model=FakeChatModel()
    )

    assert offer.truncated is True
    assert len(offer.content) == MAX_OFFER_CONTENT_LENGTH
    assert offer.content == fetched[:MAX_OFFER_CONTENT_LENGTH]


async def test_pasted_text_above_the_bound_is_refused(cv_full: Cv) -> None:
    text = "x" * (MAX_OFFER_CONTENT_LENGTH + 1)

    with pytest.raises(AppError) as error:
        await analyze_offer(
            _text_request(text, cv_full),
            fetcher=FakeFetcher(),
            model=FakeChatModel(),
        )

    assert error.value.code is ErrorCode.TEXT_TOO_LONG


async def test_blank_pasted_text_is_refused(cv_full: Cv) -> None:
    with pytest.raises(AppError) as error:
        await analyze_offer(
            _text_request("  \n\t ", cv_full),
            fetcher=FakeFetcher(),
            model=FakeChatModel(),
        )

    assert error.value.code is ErrorCode.TEXT_EMPTY


async def test_empty_fetched_content_is_fetch_empty(cv_full: Cv, offer_demo_url: str) -> None:
    fetcher = FakeFetcher(pages={offer_demo_url: FetchedPage(url=offer_demo_url, markdown="  \n")})

    with pytest.raises(AppError) as error:
        await analyze_offer(
            _url_request(offer_demo_url, cv_full), fetcher=fetcher, model=FakeChatModel()
        )

    assert error.value.code is ErrorCode.FETCH_EMPTY


class InvalidReplyChatModel(FakeChatModel):
    """Model returning an unusable reply for the extraction task."""

    def _extraction_response(self, system_text: str) -> AIMessage:
        del system_text
        return AIMessage(content="Je ne peux pas répondre en JSON.")


async def test_an_unparsable_model_reply_is_model_invalid_response(
    cv_full: Cv, offer_demo_text: str
) -> None:
    with pytest.raises(AppError) as error:
        await analyze_offer(
            _text_request(offer_demo_text, cv_full),
            fetcher=FakeFetcher(),
            model=InvalidReplyChatModel(),
        )

    assert error.value.code is ErrorCode.MODEL_INVALID_RESPONSE


async def test_without_a_key_the_model_reports_model_not_configured(
    cv_full: Cv, offer_demo_text: str
) -> None:
    model = build_chat_model(Settings.from_env({"LLM_MODE": "openrouter"}))

    with pytest.raises(AppError) as error:
        await analyze_offer(
            _text_request(offer_demo_text, cv_full),
            fetcher=FakeFetcher(),
            model=model,
        )

    assert error.value.code is ErrorCode.MODEL_NOT_CONFIGURED


@pytest.mark.parametrize(
    "code",
    [
        ErrorCode.URL_SCHEME_NOT_ALLOWED,
        ErrorCode.URL_HOST_NOT_ALLOWED,
        ErrorCode.FETCH_UNREACHABLE,
        ErrorCode.FETCH_TIMEOUT,
        ErrorCode.FETCH_TOO_LARGE,
        ErrorCode.FETCH_EMPTY,
    ],
)
async def test_fetcher_errors_are_propagated_unchanged(
    code: ErrorCode, cv_full: Cv, offer_demo_url: str
) -> None:
    fetcher = FakeFetcher(error=AppError(code))

    with pytest.raises(AppError) as error:
        await analyze_offer(
            _url_request(offer_demo_url, cv_full), fetcher=fetcher, model=FakeChatModel()
        )

    assert error.value.code is code
    assert fetcher.calls == [offer_demo_url]


async def test_cv_was_empty_is_computed_from_the_cv(
    cv_full: Cv,
    cv_empty: Cv,
    offer_demo_text: str,
) -> None:
    fetcher = FakeFetcher()
    model = FakeChatModel()

    full_offer = await analyze_offer(
        _text_request(offer_demo_text, cv_full), fetcher=fetcher, model=model
    )
    empty_offer = await analyze_offer(
        _text_request(offer_demo_text, cv_empty), fetcher=fetcher, model=model
    )

    assert full_offer.cv_was_empty is False
    assert empty_offer.cv_was_empty is True


async def test_the_identifier_and_timestamp_come_from_the_injected_helpers(
    cv_full: Cv, offer_demo_text: str
) -> None:
    fixed_clock = datetime(2026, 1, 2, 3, 4, 5, tzinfo=UTC)

    offer = await analyze_offer(
        _text_request(offer_demo_text, cv_full),
        fetcher=FakeFetcher(),
        model=FakeChatModel(),
        clock=lambda: fixed_clock,
        new_id=lambda: "offer-id",
    )

    assert offer.id == "offer-id"
    assert offer.analyzed_at == "2026-01-02T03:04:05Z"


async def test_a_model_error_is_reported_as_model_unreachable(
    cv_full: Cv, offer_demo_text: str
) -> None:
    class ExplodingChatModel(FakeChatModel):
        def _respond(self, messages: list[Any]) -> AIMessage:
            del messages
            raise RuntimeError("provider detail that must not leak")

    with pytest.raises(AppError) as error:
        await analyze_offer(
            _text_request(offer_demo_text, cv_full),
            fetcher=FakeFetcher(),
            model=ExplodingChatModel(),
        )

    assert error.value.code is ErrorCode.MODEL_UNREACHABLE
    assert "provider detail" not in str(error.value)
