"""Safe state reads: invalid data never crashes a tool and never fakes content (FR20)."""

from __future__ import annotations

from typing import Any

from resume_agent.chat.state import empty_cv, is_cv_empty, parse_cv, parse_offer
from resume_agent.domain.cv import Cv
from resume_agent.domain.offer import ActiveOffer


def test_an_invalid_or_absent_cv_becomes_an_empty_cv() -> None:
    assert parse_cv(None) == empty_cv()
    assert parse_cv("not a cv") == empty_cv()
    assert parse_cv({"personal": "broken"}) == empty_cv()


def test_a_valid_cv_is_returned_unchanged(cv_full: Cv) -> None:
    assert parse_cv(cv_full) is cv_full
    assert parse_cv(cv_full.model_dump(by_alias=True)) == cv_full


def test_an_invalid_or_absent_offer_means_no_active_offer() -> None:
    assert parse_offer(None) is None
    assert parse_offer("not an offer") is None
    assert parse_offer({"id": "x"}) is None


def test_a_valid_offer_is_returned_unchanged(offer_demo: ActiveOffer) -> None:
    assert parse_offer(offer_demo) is offer_demo
    assert parse_offer(offer_demo.model_dump(by_alias=True)) == offer_demo


def test_an_empty_cv_is_detected(cv_empty: Cv) -> None:
    assert is_cv_empty(cv_empty) is True


def test_a_filled_cv_is_not_empty(cv_full: Cv) -> None:
    assert is_cv_empty(cv_full) is False


def test_a_blank_entry_does_not_make_the_cv_non_empty(cv_empty_data: dict[str, Any]) -> None:
    data = dict(cv_empty_data)
    data["experiences"] = [
        {
            "id": "blank",
            "position": "",
            "company": "",
            "location": "",
            "start": {"month": "", "year": ""},
            "end": {"month": "", "year": ""},
            "current": True,
            "description": "  \n - \n",
        }
    ]
    data["languages"] = [{"id": "blank-language", "language": "", "level": ""}]

    assert is_cv_empty(Cv.model_validate(data)) is True


def test_blank_entries_in_every_section_are_ignored(cv_empty_data: dict[str, Any]) -> None:
    data = dict(cv_empty_data)
    data["personal"] = dict(cv_empty_data["personal"])
    data["personal"]["links"] = [{"id": "blank-link", "label": " ", "url": ""}]
    data["educations"] = [
        {
            "id": "blank-education",
            "degree": "",
            "school": " ",
            "start": {"month": "01", "year": ""},
            "end": {"month": "", "year": "2020"},
            "honors": "",
        }
    ]
    data["skillCategories"] = [{"id": "blank-skills", "name": "", "skills": " - \n"}]
    data["projects"] = [{"id": "blank-project", "name": "", "url": "", "description": " "}]

    assert is_cv_empty(Cv.model_validate(data)) is True


def test_a_single_personal_field_is_enough_to_make_the_cv_non_empty(
    cv_empty_data: dict[str, Any],
) -> None:
    data = dict(cv_empty_data)
    data["personal"] = dict(cv_empty_data["personal"])
    data["personal"]["fullName"] = "Camille Martin"

    assert is_cv_empty(Cv.model_validate(data)) is False
