"""Fixtures shared by the domain unit tests."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest

from resume_agent.domain.cv import Cv
from resume_agent.domain.offer import KeyPoints

FIXTURES_DIR = Path(__file__).resolve().parents[4] / "contracts" / "fixtures"


def load_fixture(name: str) -> Any:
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
def offer_demo() -> dict[str, Any]:
    data: dict[str, Any] = load_fixture("offer-demo.json")
    return data


@pytest.fixture
def expectations_data() -> dict[str, Any]:
    data: dict[str, Any] = load_fixture("expectations.json")
    return data


@pytest.fixture
def key_points(expectations_data: dict[str, Any]) -> KeyPoints:
    return KeyPoints.model_validate(expectations_data["offerDemo"])
