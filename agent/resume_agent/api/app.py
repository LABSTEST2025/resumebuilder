"""FastAPI application of the agent: health, offer analysis and the AG-UI endpoint."""

from __future__ import annotations

import json
import logging
from collections.abc import AsyncGenerator, Awaitable, Callable
from typing import Any, Final, cast
from urllib.parse import urlsplit
from uuid import uuid4

from ag_ui.core import RunAgentInput, RunFinishedEvent, RunStartedEvent
from ag_ui_langgraph import add_langgraph_fastapi_endpoint
from ag_ui_langgraph.agent import ProcessedEvents
from copilotkit import LangGraphAGUIAgent
from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse
from langchain_core.language_models import BaseChatModel
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.graph.state import CompiledStateGraph
from pydantic import ValidationError
from starlette.datastructures import Headers
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from resume_agent.chat.graph import build_graph
from resume_agent.config import Settings
from resume_agent.domain.errors import AppError, ErrorCode, http_status
from resume_agent.extraction.service import AnalyzeOk, AnalyzeRequest, analyze_offer
from resume_agent.fetch.ports import OfferFetcher
from resume_agent.fetch.safe_http import SafeHttpClient
from resume_agent.fetch.select import select_fetcher
from resume_agent.fetch.url_guard import GuardPolicy
from resume_agent.llm.factory import build_chat_model

logger = logging.getLogger(__name__)

INTERNAL_ERROR_CODE = "internal"
JSON_CONTENT_TYPE = "application/json"
# Same bound as the Next proxy (architecture §4.4): the browser never sends more,
# and the agent must not buffer an unbounded body before validating it.
MAX_ANALYZE_BODY_BYTES = 1_500_000
# An AG-UI run carries the CV, the active offer and the whole message history.
# 2 MB leaves room for that state while bounding what the agent buffers before
# RunAgentInput validation (findings #135 and #141).
MAX_RUN_BODY_BYTES = 2_000_000
FORBIDDEN_CODE = "forbidden"
HEALTH_PATH = "/health"

# Hosts the local agent may be reached on (finding #109).
LOCAL_HOSTNAMES: Final[frozenset[str]] = frozenset({"127.0.0.1", "localhost", "::1"})


def _hostname(host: str) -> str | None:
    """Return the hostname of a `Host` header value, without its port."""
    try:
        return urlsplit(f"http://{host}").hostname
    except ValueError:
        return None


def _is_local_host(host: str | None) -> bool:
    """Accept only loopback hostnames, with any port (finding #109)."""
    if host is None or not host.strip():
        return False
    hostname = _hostname(host.strip())
    return hostname is not None and hostname.lower() in LOCAL_HOSTNAMES


def _is_local_url(url: str) -> bool:
    """The request URL itself must target loopback, not a rebound hostname."""
    try:
        hostname = urlsplit(url).hostname
    except ValueError:
        return False
    return hostname is not None and hostname.lower() in LOCAL_HOSTNAMES


def _fetcher_name(settings: Settings) -> str:
    """Return the name of the fetcher selected by the settings."""
    return "firecrawl" if settings.firecrawl_api_key else "crawl4ai"


def _build_fetcher(settings: Settings) -> OfferFetcher:
    """Build the configured fetcher, with the guarded client its policy requires."""
    policy = GuardPolicy(allow_localhost=settings.offer_fetch_allow_localhost)
    return select_fetcher(settings, http=SafeHttpClient(policy))


def _error_response(code: str, status: int) -> JSONResponse:
    """Stable error envelope shared with the front (architecture §4.4, §7.2)."""
    return JSONResponse({"error": {"code": code}}, status_code=status)


async def _handle_app_error(request: Request, exc: Exception) -> JSONResponse:
    """Map every business error to its code and §4.4 status."""
    del request
    if not isinstance(exc, AppError):
        return _error_response(INTERNAL_ERROR_CODE, 500)
    return _error_response(exc.code.value, http_status(exc.code))


async def _handle_unexpected_error(request: Request, exc: Exception) -> JSONResponse:
    """Return ``500 internal`` without ever exposing the original message."""
    del request
    logger.error("Unexpected error (%s)", type(exc).__name__)
    return _error_response(INTERNAL_ERROR_CODE, 500)


def _is_json_content_type(request: Request) -> bool:
    """The agent only accepts JSON posts, like every JSON route of the app (§4.4)."""
    content_type = request.headers.get("content-type", "")
    return content_type.split(";", 1)[0].strip().lower() == JSON_CONTENT_TYPE


async def _read_limited_body(request: Request) -> bytes:
    """Read the body up to ``MAX_ANALYZE_BODY_BYTES``, refusing it before reading.

    A declared ``Content-Length`` above the bound is rejected without touching
    the stream; a chunked or lying client is stopped as soon as the cap is
    crossed. Both paths map to the stable ``invalid_request`` code.
    """
    announced = request.headers.get("content-length", "")
    if announced.isdigit() and int(announced) > MAX_ANALYZE_BODY_BYTES:
        raise AppError(ErrorCode.INVALID_REQUEST)

    chunks: list[bytes] = []
    received = 0
    async for chunk in request.stream():
        received += len(chunk)
        if received > MAX_ANALYZE_BODY_BYTES:
            raise AppError(ErrorCode.INVALID_REQUEST)
        chunks.append(chunk)
    return b"".join(chunks)


class _BodyTooLarge(Exception):
    """A streamed request body crossed the configured bound."""


async def _read_run_body(receive: Receive, max_bytes: int) -> bytes | None:
    """Buffer the body up to ``max_bytes``; return ``None`` on client disconnect.

    The AG-UI route sees its body through FastAPI's request parsing, so the
    bytes read here are replayed to the inner app. Reading the chunks ourselves
    is what bounds a chunked body that does not declare a ``Content-Length``.
    """
    chunks: list[bytes] = []
    received = 0
    while True:
        message: Message = await receive()
        if message["type"] == "http.disconnect":
            return None
        if message["type"] != "http.request":
            continue
        chunk = message.get("body", b"")
        received += len(chunk)
        if received > max_bytes:
            raise _BodyTooLarge
        chunks.append(chunk)
        if not message.get("more_body", False):
            return b"".join(chunks)


class _RunBodyLimitMiddleware:
    """Refuse an oversized ``POST /`` body before FastAPI parses it (#135, #141)."""

    def __init__(self, app: ASGIApp, *, max_bytes: int = MAX_RUN_BODY_BYTES) -> None:
        self._app = app
        self._max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http" or scope.get("method") != "POST" or scope.get("path") != "/":
            await self._app(scope, receive, send)
            return

        announced = Headers(scope=scope).get("content-length")
        if announced is not None and announced.isdigit() and int(announced) > self._max_bytes:
            await _error_response(ErrorCode.INVALID_REQUEST.value, 413)(scope, receive, send)
            return

        try:
            body = await _read_run_body(receive, self._max_bytes)
        except _BodyTooLarge:
            await _error_response(ErrorCode.INVALID_REQUEST.value, 413)(scope, receive, send)
            return
        if body is None:
            return

        replayed = False

        async def replay() -> Message:
            """Serve the buffered body once, then forward disconnect messages."""
            nonlocal replayed
            if not replayed:
                replayed = True
                return {"type": "http.request", "body": body, "more_body": False}
            return await receive()

        await self._app(scope, replay, send)


async def _read_analyze_request(request: Request) -> AnalyzeRequest:
    """Parse and validate the body, mapping every failure to ``invalid_request``."""
    body = await _read_limited_body(request)
    try:
        payload: Any = json.loads(body)
    except (ValueError, UnicodeDecodeError):
        raise AppError(ErrorCode.INVALID_REQUEST) from None
    try:
        return AnalyzeRequest.model_validate(payload)
    except ValidationError:
        raise AppError(ErrorCode.INVALID_REQUEST) from None


class _RunScopedLangGraphAGUIAgent(LangGraphAGUIAgent):
    """AG-UI agent that gives every run its own checkpoint scope.

    The front resends the whole state on every run (architecture §4.8), so the
    checkpointer only needs to live for one run. A shared thread id would let
    the first run to finish delete the state another concurrent run is still
    using (findings #125, #128, #132, #134, #137, #139): the internal key is
    therefore ``thread_id:run_id``, and only that key is deleted in ``finally``.
    """

    def __init__(
        self,
        *,
        name: str,
        graph: CompiledStateGraph[Any, Any, Any, Any],
        checkpointer: BaseCheckpointSaver[Any],
        **kwargs: Any,
    ) -> None:
        super().__init__(name=name, graph=graph, **kwargs)
        self._checkpointer = checkpointer

    def clone(self) -> _RunScopedLangGraphAGUIAgent:
        """Clone for one request, keeping the shared checkpointer to clear later."""
        return type(self)(
            name=self.name,
            graph=self.graph,
            description=self.description,
            config=dict(self.config) if self.config else None,
            checkpointer=self._checkpointer,
        )

    async def run(self, input_data: RunAgentInput) -> AsyncGenerator[ProcessedEvents, None]:
        """Stream the run under a private checkpoint key, then delete that key."""
        public_thread_id = input_data.thread_id or str(uuid4())
        run_id = input_data.run_id or str(uuid4())
        checkpoint_key = f"{public_thread_id}:{run_id}"
        request = input_data.model_copy(update={"thread_id": checkpoint_key, "run_id": run_id})
        # The AG-UI package ships no type marker (mypy config ignores it), so
        # restate the base signature we rely on instead of calling an untyped one.
        run = cast(
            Callable[[RunAgentInput], AsyncGenerator[ProcessedEvents, None]],
            super().run,
        )
        try:
            async for event in run(request):
                yield _public_thread_event(
                    event,
                    public_thread_id=public_thread_id,
                    checkpoint_key=checkpoint_key,
                )
        finally:
            await self._checkpointer.adelete_thread(checkpoint_key)


def _public_thread_event(
    event: ProcessedEvents, *, public_thread_id: str, checkpoint_key: str
) -> ProcessedEvents:
    """Report the client's thread id while the saver keeps the per-run key."""
    if isinstance(event, RunStartedEvent | RunFinishedEvent) and (
        event.thread_id == checkpoint_key
    ):
        return event.model_copy(update={"thread_id": public_thread_id})
    return event


def create_app(
    settings: Settings,
    *,
    model: BaseChatModel | None = None,
    fetcher: OfferFetcher | None = None,
) -> FastAPI:
    """Create the agent app, assembling the chat graph and the extraction service."""
    chat_model = model if model is not None else build_chat_model(settings)
    offer_fetcher = fetcher if fetcher is not None else _build_fetcher(settings)

    app = FastAPI(
        title="Atelier CV agent",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )
    app.add_exception_handler(AppError, _handle_app_error)
    app.add_exception_handler(Exception, _handle_unexpected_error)
    # Added before the host guard so the guard stays the outermost middleware:
    # an unauthorised request is refused before its body is read.
    app.add_middleware(_RunBodyLimitMiddleware, max_bytes=MAX_RUN_BODY_BYTES)

    @app.middleware("http")
    async def _guard_local_requests(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        """Block DNS-rebinding requests to the local agent (finding #109).

        `POST /` (AG-UI) and `POST /offer/analyze` spend the operator's model
        key. A page on an attacker hostname that rebinds to 127.0.0.1 is
        same-origin from the browser's view, so the JSON-only rule is not
        enough: the `Host` must be loopback, and a present `Origin` must match
        it. `/health` stays reachable without the guard.
        """
        if request.url.path == HEALTH_PATH:
            return await call_next(request)

        host = request.headers.get("host")
        if not _is_local_host(host) or not _is_local_url(str(request.url)):
            return _error_response(FORBIDDEN_CODE, 403)

        origin = request.headers.get("origin")
        if origin is not None and origin != f"http://{host}":
            return _error_response(FORBIDDEN_CODE, 403)

        return await call_next(request)

    @app.get("/health")
    def health() -> dict[str, str]:
        """Return the health status without any secret."""
        return {
            "status": "ok",
            "llmMode": settings.llm_mode,
            "fetcher": _fetcher_name(settings),
        }

    @app.post("/offer/analyze")
    async def analyze_offer_endpoint(request: Request) -> JSONResponse:
        """Analyze an offer from a URL or pasted text (§4.4, §4.5)."""
        if not _is_json_content_type(request):
            return _error_response(ErrorCode.INVALID_REQUEST.value, 415)
        analyze_request = await _read_analyze_request(request)
        offer = await analyze_offer(analyze_request, fetcher=offer_fetcher, model=chat_model)
        return JSONResponse(AnalyzeOk(offer=offer).model_dump(mode="json", by_alias=True))

    # POST / runs the LangGraph agent over AG-UI; the helper also registers a
    # /health route, so ours above must stay first to win the match. The saver
    # is exposed on `app.state` for the tests that check no thread survives a run.
    checkpointer = InMemorySaver()
    app.state.checkpointer = checkpointer
    add_langgraph_fastapi_endpoint(
        app,
        _RunScopedLangGraphAGUIAgent(
            name="default",
            graph=build_graph(chat_model, checkpointer=checkpointer),
            checkpointer=checkpointer,
        ),
        path="/",
    )

    return app
