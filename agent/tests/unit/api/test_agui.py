"""AG-UI endpoint at ``/``: runs, error propagation and run-scoped checkpoints (§4.5, §4.8)."""

from __future__ import annotations

import json
from typing import Any, NoReturn

from fastapi import FastAPI
from fastapi.testclient import TestClient
from langchain_core.messages import BaseMessage
from langgraph.checkpoint.memory import InMemorySaver

from resume_agent.api.app import create_app
from resume_agent.config import Settings
from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.llm.fake import FakeChatModel
from tests.fakes import FakeFetcher


class FailingChatModel(FakeChatModel):
    """Model raising a business error during every chat run."""

    def _respond(self, messages: list[BaseMessage]) -> NoReturn:
        del messages
        raise AppError(ErrorCode.MODEL_NOT_CONFIGURED)


def _run_payload(
    cv: dict[str, Any], *, thread_id: str = "thread-1", run_id: str = "run-1"
) -> dict[str, Any]:
    return {
        "threadId": thread_id,
        "runId": run_id,
        "messages": [{"id": "message-1", "role": "user", "content": "Bonjour"}],
        "state": {"cv": cv, "offer": None},
    }


def _events(body: str) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    for line in body.splitlines():
        if line.startswith("data: "):
            decoded = json.loads(line[len("data: ") :])
            if isinstance(decoded, dict):
                events.append(decoded)
    return events


def _app(settings: Settings, model: FakeChatModel) -> FastAPI:
    return create_app(settings, model=model, fetcher=FakeFetcher())


def _client(settings: Settings, model: FakeChatModel) -> TestClient:
    return TestClient(_app(settings, model), base_url="http://127.0.0.1:8123")


def _checkpointer(app: FastAPI) -> InMemorySaver:
    checkpointer = app.state.checkpointer
    assert isinstance(checkpointer, InMemorySaver)
    return checkpointer


def _finished(response: Any) -> None:
    assert response.status_code == 200
    types = [event["type"] for event in _events(response.text)]
    assert types[0] == "RUN_STARTED"
    assert types[-1] == "RUN_FINISHED"
    assert "RUN_ERROR" not in types


def test_a_run_with_the_fake_model_starts_and_finishes(
    settings: Settings, cv_full_data: dict[str, Any]
) -> None:
    response = _client(settings, FakeChatModel()).post("/", json=_run_payload(cv_full_data))

    _finished(response)


def test_a_business_error_during_a_run_becomes_a_run_error_carrying_the_code(
    settings: Settings, cv_full_data: dict[str, Any]
) -> None:
    response = _client(settings, FailingChatModel()).post("/", json=_run_payload(cv_full_data))

    assert response.status_code == 200
    events = _events(response.text)
    errors = [event for event in events if event["type"] == "RUN_ERROR"]
    assert len(errors) == 1
    assert errors[0]["message"] == "model_not_configured"
    assert "MODEL_NOT_CONFIGURED" not in response.text


def test_no_thread_survives_runs_on_distinct_threads(
    settings: Settings, cv_full_data: dict[str, Any]
) -> None:
    app = _app(settings, FakeChatModel())
    client = TestClient(app, base_url="http://127.0.0.1:8123")

    for index in range(5):
        response = client.post(
            "/",
            json=_run_payload(cv_full_data, thread_id=f"thread-{index}", run_id=f"run-{index}"),
        )
        _finished(response)

    # The front resends the whole state on every run (architecture §4.8): keeping
    # the CV, the offer and the messages in the process would serve no purpose.
    checkpointer = _checkpointer(app)
    assert checkpointer.storage == {}
    assert checkpointer.writes == {}
    assert checkpointer.blobs == {}


def test_a_thread_is_cleared_after_a_failed_run(
    settings: Settings, cv_full_data: dict[str, Any]
) -> None:
    app = _app(settings, FailingChatModel())
    response = TestClient(app, base_url="http://127.0.0.1:8123").post(
        "/", json=_run_payload(cv_full_data)
    )

    assert response.status_code == 200
    assert any(event["type"] == "RUN_ERROR" for event in _events(response.text))
    assert _checkpointer(app).storage == {}


def test_a_later_run_on_the_same_thread_still_gets_the_full_state(
    settings: Settings, cv_full_data: dict[str, Any]
) -> None:
    app = _app(settings, FakeChatModel())
    client = TestClient(app, base_url="http://127.0.0.1:8123")

    _finished(client.post("/", json=_run_payload(cv_full_data, run_id="run-1")))
    # The checkpoint no longer exists, so the second run may only rely on the
    # state and messages the client sends, exactly like the architecture states.
    _finished(client.post("/", json=_run_payload(cv_full_data, run_id="run-2")))


def test_a_foreign_host_cannot_start_a_run(
    settings: Settings, cv_full_data: dict[str, Any]
) -> None:
    """The AG-UI endpoint spends the operator's model key (finding #109)."""
    response = _client(settings, FakeChatModel()).post(
        "/",
        json=_run_payload(cv_full_data),
        headers={
            "host": "attacker.example:8123",
            "origin": "http://attacker.example:8123",
        },
    )

    assert response.status_code == 403
    assert response.json() == {"error": {"code": "forbidden"}}


def test_a_foreign_origin_cannot_start_a_run(
    settings: Settings, cv_full_data: dict[str, Any]
) -> None:
    response = _client(settings, FakeChatModel()).post(
        "/",
        json=_run_payload(cv_full_data),
        headers={"host": "127.0.0.1:8123", "origin": "http://attacker.example:8123"},
    )

    assert response.status_code == 403
    assert response.json() == {"error": {"code": "forbidden"}}
