"""Tests of the Pydantic offer mirror."""

from __future__ import annotations

from typing import Any

import pytest
from pydantic import ValidationError

from resume_agent.domain.offer import (
    MAX_OFFER_CONTENT_LENGTH,
    ActiveOffer,
    KeyPoints,
    TextOfferSource,
    UrlOfferSource,
)


def _active_offer(offer_demo_json: dict[str, Any], key_points: KeyPoints) -> dict[str, Any]:
    return {
        "id": "offer-1",
        "source": {"kind": "url", "url": offer_demo_json["url"]},
        "analyzedAt": "2026-11-13T09:42:00Z",
        "content": offer_demo_json["text"],
        "truncated": False,
        "cvWasEmpty": False,
        "keyPoints": key_points.model_dump(by_alias=True),
    }


def test_key_points_are_an_exact_mirror(
    key_points: KeyPoints, expectations_data: dict[str, Any]
) -> None:
    assert key_points.model_dump(by_alias=True) == expectations_data["offerDemo"]
    assert key_points.required_skills[0] == "React"


def test_active_offer_accepts_url_and_text_sources(
    offer_demo_json: dict[str, Any], key_points: KeyPoints
) -> None:
    url_offer = ActiveOffer.model_validate(_active_offer(offer_demo_json, key_points))
    text_offer = ActiveOffer.model_validate(
        {**_active_offer(offer_demo_json, key_points), "source": {"kind": "text"}}
    )

    assert isinstance(url_offer.source, UrlOfferSource)
    assert isinstance(text_offer.source, TextOfferSource)
    assert url_offer.analyzed_at == "2026-11-13T09:42:00Z"
    assert url_offer.cv_was_empty is False


def test_active_offer_rejects_an_invalid_url(
    offer_demo_json: dict[str, Any], key_points: KeyPoints
) -> None:
    payload = _active_offer(offer_demo_json, key_points)
    payload["source"] = {"kind": "url", "url": "not a url"}
    with pytest.raises(ValidationError):
        ActiveOffer.model_validate(payload)


def test_active_offer_rejects_an_unknown_source_kind(
    offer_demo_json: dict[str, Any], key_points: KeyPoints
) -> None:
    payload = _active_offer(offer_demo_json, key_points)
    payload["source"] = {"kind": "other"}
    with pytest.raises(ValidationError):
        ActiveOffer.model_validate(payload)


def test_active_offer_rejects_content_over_the_limit(
    offer_demo_json: dict[str, Any], key_points: KeyPoints
) -> None:
    payload = _active_offer(offer_demo_json, key_points)
    payload["content"] = "x" * (MAX_OFFER_CONTENT_LENGTH + 1)
    with pytest.raises(ValidationError):
        ActiveOffer.model_validate(payload)


def test_nullable_text_fields_are_kept(
    key_points: KeyPoints, expectations_data: dict[str, Any]
) -> None:
    data = dict(expectations_data["offerDemo"])
    data["jobTitle"] = None
    parsed = KeyPoints.model_validate(data)
    assert parsed.job_title is None
    assert key_points.job_title is not None
