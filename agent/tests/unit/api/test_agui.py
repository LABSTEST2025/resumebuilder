"""AG-UI endpoint at ``/``: runs, error propagation and run-scoped checkpoints (§4.5, §4.8)."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Iterator
from typing import Any, NoReturn

import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient
from langchain_core.callbacks import AsyncCallbackManagerForLLMRun
from langchain_core.messages import BaseMessage
from langchain_core.outputs import ChatResult
from langgraph.checkpoint.memory import InMemorySaver
from pydantic import PrivateAttr

from resume_agent.api.app import MAX_RUN_BODY_BYTES, create_app
from resume_agent.config import Settings
from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.llm.fake import FakeChatModel
from tests.fakes import FakeFetcher


class FailingChatModel(FakeChatModel):
    """Model raising a business error during every chat run."""

    def _respond(self, messages: list[BaseMessage]) -> NoReturn:
        del messages
        raise AppError(ErrorCode.MODEL_NOT_CONFIGURED)


class BlockingChatModel(FakeChatModel):
    """Model that never answers: only cancellation can end the run."""

    async def _agenerate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        **kwargs: Any,
    ) -> ChatResult:
        del messages, stop, run_manager, kwargs
        await asyncio.Event().wait()
        raise AssertionError("the blocking model must be cancelled")


class InterleavedChatModel(FakeChatModel):
    """Hold two runs in flight, then release the second once the first is over.

    The first model call returns as soon as both runs have reached it; the
    second stays blocked until the test releases it, so the first run finishes
    (and cleans its checkpoint) while the second is still running.
    """

    _arrived: int = PrivateAttr(default=0)
    _both_arrived: asyncio.Event = PrivateAttr(default_factory=asyncio.Event)
    _release_second: asyncio.Event = PrivateAttr(default_factory=asyncio.Event)

    async def _agenerate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        **kwargs: Any,
    ) -> ChatResult:
        self._arrived += 1
        arrival = self._arrived
        if arrival >= 2:
            self._both_arrived.set()
        await self._both_arrived.wait()
        if arrival > 1:
            await self._release_second.wait()
        return await super()._agenerate(messages, stop, run_manager, **kwargs)

    def release_second(self) -> None:
        """Let the run that is still blocked finish."""
        self._release_second.set()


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


async def test_two_interleaved_runs_on_one_thread_both_finish_and_clear_their_keys(
    settings: Settings, cv_full_data: dict[str, Any]
) -> None:
    """Findings #125, #128, #132, #134, #137 and #139: one run per checkpoint key."""
    model = InterleavedChatModel()
    app = _app(settings, model)
    transport = httpx.ASGITransport(app=app)

    async with httpx.AsyncClient(transport=transport, base_url="http://127.0.0.1:8123") as client:
        first = asyncio.create_task(
            client.post("/", json=_run_payload(cv_full_data, thread_id="shared", run_id="run-1"))
        )
        second = asyncio.create_task(
            client.post("/", json=_run_payload(cv_full_data, thread_id="shared", run_id="run-2"))
        )

        done, pending = await asyncio.wait(
            {first, second}, timeout=5, return_when=asyncio.FIRST_COMPLETED
        )
        assert len(done) == 1
        assert len(pending) == 1
        first_response = done.pop().result()
        _finished(first_response)
        # The per-run key stays internal: the client sees the thread id it sent.
        assert _events(first_response.text)[0]["threadId"] == "shared"

        # The first run deleted only its own key, not the one the second still uses.
        assert set(_checkpointer(app).storage) in (
            {"shared:run-1"},
            {"shared:run-2"},
        )

        model.release_second()
        remaining = pending.pop()
        _finished(await asyncio.wait_for(remaining, timeout=5))

    checkpointer = _checkpointer(app)
    assert checkpointer.storage == {}
    assert checkpointer.writes == {}
    assert checkpointer.blobs == {}


async def test_a_disconnect_mid_run_clears_the_run_checkpoint(
    settings: Settings, cv_full_data: dict[str, Any]
) -> None:
    """Finding #129: rely on ``finally``, not on a completed generator."""
    app = _app(settings, BlockingChatModel())
    body = json.dumps(_run_payload(cv_full_data)).encode()
    scope: dict[str, Any] = {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.3"},
        "http_version": "1.1",
        "method": "POST",
        "scheme": "http",
        "path": "/",
        "raw_path": b"/",
        "query_string": b"",
        "root_path": "",
        "headers": [
            (b"host", b"127.0.0.1:8123"),
            (b"content-type", b"application/json"),
            (b"content-length", str(len(body)).encode()),
        ],
        "client": ("127.0.0.1", 12345),
        "server": ("127.0.0.1", 8123),
    }
    request_sent = False
    started = asyncio.Event()
    sent: list[bytes] = []

    async def receive() -> dict[str, Any]:
        nonlocal request_sent
        if not request_sent:
            request_sent = True
            return {"type": "http.request", "body": body, "more_body": False}
        await started.wait()
        return {"type": "http.disconnect"}

    async def send(message: dict[str, Any]) -> None:
        if message["type"] != "http.response.body":
            return
        chunk = message.get("body", b"")
        sent.append(chunk)
        if b"RUN_STARTED" in chunk:
            started.set()

    await asyncio.wait_for(app(scope, receive, send), timeout=5)

    response_text = b"".join(sent)
    assert b"RUN_STARTED" in response_text
    assert b"RUN_FINISHED" not in response_text
    checkpointer = _checkpointer(app)
    assert checkpointer.storage == {}
    assert checkpointer.writes == {}
    assert checkpointer.blobs == {}


def test_an_oversized_run_body_is_refused_before_parsing(
    settings: Settings, cv_full_data: dict[str, Any]
) -> None:
    """Finding #135 / #141: the AG-UI body is bounded before RunAgentInput parsing."""
    app = _app(settings, FailingChatModel())
    payload = json.dumps(_run_payload(cv_full_data)).encode()
    oversized = payload + b" " * (MAX_RUN_BODY_BYTES + 1 - len(payload))

    response = TestClient(app, base_url="http://127.0.0.1:8123").post(
        "/",
        content=oversized,
        headers={"content-type": "application/json"},
    )

    assert response.status_code == 413
    assert response.json() == {"error": {"code": "invalid_request"}}
    assert _checkpointer(app).storage == {}


def test_a_streamed_run_body_past_the_cap_is_refused_before_parsing(
    settings: Settings, cv_full_data: dict[str, Any]
) -> None:
    """A chunked body does not announce its size: the cap is constated while reading."""
    app = _app(settings, FailingChatModel())

    def chunks() -> Iterator[bytes]:
        yield b'{"threadId":"thread-1","runId":"run-1","messages":['
        yield b"x" * (MAX_RUN_BODY_BYTES + 1)

    response = TestClient(app, base_url="http://127.0.0.1:8123").post(
        "/",
        content=chunks(),
        headers={"content-type": "application/json"},
    )

    assert response.status_code == 413
    assert response.json() == {"error": {"code": "invalid_request"}}
    assert _checkpointer(app).storage == {}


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
