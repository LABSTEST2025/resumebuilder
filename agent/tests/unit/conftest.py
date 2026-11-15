"""Contract fixtures shared by the agent unit tests (no side effect, no network)."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from resume_agent.domain.cv import Cv
from resume_agent.domain.offer import ActiveOffer, KeyPoints

FIXTURES_DIR = Path(__file__).resolve().parents[3] / "contracts" / "fixtures"


def load_fixture(name: str) -> Any:
    """Read one shared contract fixture from ``contracts/fixtures``."""
    return json.loads((FIXTURES_DIR / name).read_text(encoding="utf-8"))


@pytest.fixture
def cv_full_data() -> dict[str, Any]:
    data: dict[str, Any] = load_fixture("cv-full.json")
    return data


@pytest.fixture
def cv_empty_data() -> dict[str, Any]:
    data: dict[str, Any] = load_fixture("cv-empty.json")
    return data


@pytest.fixture
def cv_full(cv_full_data: dict[str, Any]) -> Cv:
    return Cv.model_validate(cv_full_data)


@pytest.fixture
def cv_empty(cv_empty_data: dict[str, Any]) -> Cv:
    return Cv.model_validate(cv_empty_data)


@pytest.fixture
def expectations_data() -> dict[str, Any]:
    data: dict[str, Any] = load_fixture("expectations.json")
    return data


@pytest.fixture
def offer_demo_json() -> dict[str, Any]:
    data: dict[str, Any] = load_fixture("offer-demo.json")
    return data


@pytest.fixture
def offer_demo_text(offer_demo_json: dict[str, Any]) -> str:
    text: str = offer_demo_json["text"]
    return text


@pytest.fixture
def offer_demo_url(offer_demo_json: dict[str, Any]) -> str:
    url: str = offer_demo_json["url"]
    return url


@pytest.fixture
def key_points(expectations_data: dict[str, Any]) -> KeyPoints:
    return KeyPoints.model_validate(expectations_data["offerDemo"])


@pytest.fixture
def offer_demo_data(expectations_data: dict[str, Any], offer_demo_text: str) -> dict[str, Any]:
    return {
        "id": "offer-1",
        "source": {"kind": "text"},
        "analyzedAt": "2026-11-14T10:00:00Z",
        "content": offer_demo_text,
        "truncated": False,
        "cvWasEmpty": False,
        "keyPoints": expectations_data["offerDemo"],
    }


@pytest.fixture
def offer_demo(offer_demo_data: dict[str, Any]) -> ActiveOffer:
    return ActiveOffer.model_validate(offer_demo_data)
