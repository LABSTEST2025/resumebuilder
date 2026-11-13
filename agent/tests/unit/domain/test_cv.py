"""Tests of the Pydantic CV mirror."""

from __future__ import annotations

import copy
from typing import Any

import pytest
from pydantic import ValidationError

from resume_agent.domain.cv import (
    LANGUAGE_LEVELS,
    MONTHS,
    Cv,
    Language,
    MonthYear,
)


def test_full_fixture_round_trips_with_camel_case_aliases(
    cv_full: Cv, cv_full_data: dict[str, Any]
) -> None:
    assert cv_full.model_dump(by_alias=True) == cv_full_data
    assert cv_full.personal.full_name == "Camille Martin"
    assert cv_full.skill_categories[0].name == "Langages"


def test_empty_fixture_round_trips_with_camel_case_aliases(
    cv_empty: Cv, cv_empty_data: dict[str, Any]
) -> None:
    assert cv_empty.model_dump(by_alias=True) == cv_empty_data


def test_unknown_fields_are_ignored(cv_full_data: dict[str, Any]) -> None:
    data = copy.deepcopy(cv_full_data)
    data["personal"]["unknownField"] = "ignored"
    cv = Cv.model_validate(data)
    assert "unknownField" not in cv.model_dump(by_alias=True)["personal"]


def test_snake_case_field_names_are_accepted() -> None:
    month_year = MonthYear(month="03", year="2022")
    language = Language(id="1", language="Français", level="native")
    assert month_year.month == "03"
    assert language.level == "native"


def test_rejects_an_unknown_month(cv_full_data: dict[str, Any]) -> None:
    data = copy.deepcopy(cv_full_data)
    data["experiences"][0]["start"]["month"] = "13"
    with pytest.raises(ValidationError):
        Cv.model_validate(data)


def test_rejects_a_year_that_is_not_four_digits(cv_full_data: dict[str, Any]) -> None:
    data = copy.deepcopy(cv_full_data)
    data["educations"][0]["end"]["year"] = "21"
    with pytest.raises(ValidationError):
        Cv.model_validate(data)


def test_rejects_an_unknown_language_level(cv_full_data: dict[str, Any]) -> None:
    data = copy.deepcopy(cv_full_data)
    data["languages"][0]["level"] = "D1"
    with pytest.raises(ValidationError):
        Cv.model_validate(data)


def test_documented_choices() -> None:
    assert len(MONTHS) == 13
    assert "native" in LANGUAGE_LEVELS
