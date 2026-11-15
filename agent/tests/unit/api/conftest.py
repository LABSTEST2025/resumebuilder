"""No-network guard for the agent API unit tests (fixtures live in ``unit/conftest``)."""

from __future__ import annotations

import socket

import pytest

from resume_agent.config import Settings


@pytest.fixture(autouse=True)
def no_network(monkeypatch: pytest.MonkeyPatch) -> None:
    """Fail every socket or DNS access: the API tests use TestClient only."""

    def blocked(*args: object, **kwargs: object) -> None:
        del args, kwargs
        raise AssertionError("network access is forbidden in API unit tests")

    monkeypatch.setattr(socket.socket, "connect", blocked)
    monkeypatch.setattr(socket.socket, "connect_ex", blocked)
    monkeypatch.setattr(socket, "create_connection", blocked)
    monkeypatch.setattr(socket, "getaddrinfo", blocked)


@pytest.fixture
def settings() -> Settings:
    return Settings.from_env({"LLM_MODE": "fake"})
