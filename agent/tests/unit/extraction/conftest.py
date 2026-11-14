"""Fixtures for the offer extraction unit tests (no network, no real model)."""

from __future__ import annotations

import json
import socket
from pathlib import Path
from typing import Any

import pytest

from resume_agent.domain.cv import Cv
from resume_agent.domain.offer import KeyPoints

FIXTURES_DIR = Path(__file__).resolve().parents[4] / "contracts" / "fixtures"


def load_fixture(name: str) -> Any:
    return json.loads((FIXTURES_DIR / name).read_text(encoding="utf-8"))


@pytest.fixture(autouse=True)
def no_network(monkeypatch: pytest.MonkeyPatch) -> None:
    """Fail every socket or DNS access: extraction never depends on the network."""

    def blocked(*args: object, **kwargs: object) -> None:
        del args, kwargs
        raise AssertionError("network access is forbidden in extraction unit tests")

    monkeypatch.setattr(socket.socket, "connect", blocked)
    monkeypatch.setattr(socket.socket, "connect_ex", blocked)
    monkeypatch.setattr(socket, "create_connection", blocked)
    monkeypatch.setattr(socket, "getaddrinfo", blocked)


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
def offer_demo_text() -> str:
    text: str = load_fixture("offer-demo.json")["text"]
    return text


@pytest.fixture
def offer_demo_url() -> str:
    url: str = load_fixture("offer-demo.json")["url"]
    return url


@pytest.fixture
def key_points(expectations_data: dict[str, Any]) -> KeyPoints:
    return KeyPoints.model_validate(expectations_data["offerDemo"])
