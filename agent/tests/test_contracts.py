"""Cross-language contract tests: the same fixtures must reach the same results."""

from __future__ import annotations

import json
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import pytest

from resume_agent.domain.cv import Cv
from resume_agent.domain.matching import compute_coverage
from resume_agent.domain.offer import ActiveOffer, KeyPoints
from resume_agent.domain.targets import read_target, split_lines
from resume_agent.extraction.service import AnalyzeOk, AnalyzeRequest, analyze_offer
from resume_agent.fetch.ports import FetchedPage
from resume_agent.llm.fake import FakeChatModel
from tests.fakes import FakeFetcher

FIXTURES_DIR = Path(__file__).resolve().parents[2] / "contracts" / "fixtures"


def _load(name: str) -> Any:
    return json.loads((FIXTURES_DIR / name).read_text(encoding="utf-8"))


def _load_cv(fixture: str) -> Cv:
    return Cv.model_validate(_load(fixture))


def _load_key_points(fixture: str, expectations: dict[str, Any]) -> KeyPoints:
    if fixture == "offerDemo":
        return KeyPoints.model_validate(expectations["offerDemo"])
    raise AssertionError(f"Unknown key points fixture: {fixture}")


def _target_payload(value: Any) -> dict[str, str] | None:
    if value is None:
        return None
    return {"value": value.value, "kind": value.kind, "label": value.label}


@pytest.fixture(scope="module")
def expectations() -> dict[str, Any]:
    data: dict[str, Any] = _load("expectations.json")
    return data


def test_every_cv_fixture_validates_with_the_pydantic_schema() -> None:
    for fixture in ("cv-full.json", "cv-empty.json"):
        raw = _load(fixture)
        model = Cv.model_validate(raw)
        assert model.model_dump(by_alias=True) == raw


def test_offer_fixtures_validate_with_the_pydantic_schema(
    expectations: dict[str, Any],
) -> None:
    key_points = KeyPoints.model_validate(expectations["offerDemo"])
    offer_demo = _load("offer-demo.json")

    base = {
        "id": "00000000-0000-4000-8000-000000000001",
        "analyzedAt": "2026-11-13T09:42:00Z",
        "content": offer_demo["text"],
        "truncated": False,
        "cvWasEmpty": False,
        "keyPoints": key_points.model_dump(by_alias=True),
    }
    url_offer = ActiveOffer.model_validate(
        {**base, "source": {"kind": "url", "url": offer_demo["url"]}}
    )
    text_offer = ActiveOffer.model_validate({**base, "source": {"kind": "text"}})

    assert url_offer.key_points == key_points
    assert text_offer.source.kind == "text"


async def test_the_analyze_ok_fixture_is_exactly_what_the_agent_produces() -> None:
    offer_demo = _load("offer-demo.json")
    request = AnalyzeRequest.model_validate(
        {
            "source": {"kind": "url", "url": offer_demo["url"]},
            "cv": _load("cv-full.json"),
        }
    )
    fetcher = FakeFetcher(
        pages={offer_demo["url"]: FetchedPage(url=offer_demo["url"], markdown=offer_demo["text"])}
    )

    produced = await analyze_offer(
        request,
        fetcher=fetcher,
        model=FakeChatModel(),
        clock=lambda: datetime(2026, 11, 13, 9, 42, tzinfo=UTC),
        new_id=lambda: "00000000-0000-4000-8000-000000000001",
    )
    payload = AnalyzeOk(offer=produced).model_dump(mode="json", by_alias=True)

    assert payload == _load("analyze-ok.json")
    assert produced.analyzed_at.endswith("Z")


def test_catalog_id_is_published_in_the_shared_fixture(
    expectations: dict[str, Any],
) -> None:
    assert expectations["catalogId"] == "copilotkit://atelier-cv-catalog"


def test_every_target_case_reaches_the_same_value_kind_and_label(
    expectations: dict[str, Any],
) -> None:
    cv = _load_cv(expectations["targetReads"]["cvFixture"])
    for case in expectations["targetReads"]["cases"]:
        actual = read_target(cv, case["target"])
        assert _target_payload(actual) == case["expected"], case["target"]


def test_every_split_lines_case_reaches_the_same_lines(
    expectations: dict[str, Any],
) -> None:
    for case in expectations["splitLines"]:
        assert split_lines(case["text"]) == case["lines"], case["text"]


def test_every_coverage_case_reaches_the_same_results(
    expectations: dict[str, Any],
) -> None:
    for case in expectations["coverage"]:
        coverage = compute_coverage(
            _load_cv(case["cvFixture"]),
            _load_key_points(case["keyPoints"], expectations),
        )

        assert [{"label": item.label, "status": item.status} for item in coverage.required] == case[
            "required"
        ], case["cvFixture"]
        assert [
            {"label": item.label, "status": item.status} for item in coverage.preferred
        ] == case["preferred"], case["cvFixture"]
        assert coverage.covered_count == case["coveredCount"]
        assert coverage.required_count == case["requiredCount"]
