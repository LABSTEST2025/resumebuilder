"""Fixtures for the chat unit tests: contract fixtures and a no-network guard (NFR7)."""

from __future__ import annotations

import json
import socket
from pathlib import Path
from typing import Any

import pytest

from resume_agent.domain.cv import Cv
from resume_agent.domain.offer import ActiveOffer

FIXTURES_DIR = Path(__file__).resolve().parents[4] / "contracts" / "fixtures"


@pytest.fixture(autouse=True)
def no_network(monkeypatch: pytest.MonkeyPatch) -> None:
    """Fail every socket or DNS access: these tests never depend on the network."""

    def blocked(*args: object, **kwargs: object) -> None:
        del args, kwargs
        raise AssertionError("network access is forbidden in chat unit tests")

    monkeypatch.setattr(socket.socket, "connect", blocked)
    monkeypatch.setattr(socket.socket, "connect_ex", blocked)
    monkeypatch.setattr(socket, "create_connection", blocked)
    monkeypatch.setattr(socket, "getaddrinfo", blocked)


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
def expectations_data() -> dict[str, Any]:
    data: dict[str, Any] = load_fixture("expectations.json")
    return data


@pytest.fixture
def offer_demo_text() -> str:
    text: str = load_fixture("offer-demo.json")["text"]
    return text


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
