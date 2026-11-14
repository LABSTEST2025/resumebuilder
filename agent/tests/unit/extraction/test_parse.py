"""Parsing and validation of the model reply (FR17, architecture §7.2)."""

from __future__ import annotations

import json
from typing import Any

import pytest

from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.domain.offer import KeyPoints
from resume_agent.extraction.parse import parse_key_points


def test_a_bare_json_reply_is_validated_into_key_points(
    expectations_data: dict[str, Any], key_points: KeyPoints
) -> None:
    reply = json.dumps(expectations_data["offerDemo"])

    assert parse_key_points(reply) == key_points


def test_a_fenced_json_reply_is_accepted(
    expectations_data: dict[str, Any], key_points: KeyPoints
) -> None:
    reply = f"```json\n{json.dumps(expectations_data['offerDemo'], ensure_ascii=False)}\n```"

    assert parse_key_points(reply) == key_points


@pytest.mark.parametrize(
    "reply",
    [
        "pas du JSON",
        "",
        "[]",
        '{"jobTitle": "Poste"}',
        '{"jobTitle": 1, "company": null, "location": null, "contractType": null, '
        '"missions": [], "requiredSkills": [], "preferredSkills": [], "keywords": [], '
        '"cvHighlights": []}',
    ],
)
def test_an_unreadable_or_non_conforming_reply_is_model_invalid_response(reply: str) -> None:
    with pytest.raises(AppError) as error:
        parse_key_points(reply)

    assert error.value.code is ErrorCode.MODEL_INVALID_RESPONSE
    assert str(error.value) == "model_invalid_response"
