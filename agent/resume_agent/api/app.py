"""FastAPI application of the agent: health, offer analysis and the AG-UI endpoint."""

from __future__ import annotations

import logging
from collections.abc import Awaitable, Callable
from typing import Any, Final
from urllib.parse import urlsplit

from ag_ui_langgraph import add_langgraph_fastapi_endpoint
from copilotkit import LangGraphAGUIAgent
from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse
from langchain_core.language_models import BaseChatModel
from langgraph.checkpoint.memory import MemorySaver
from pydantic import ValidationError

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


async def _read_analyze_request(request: Request) -> AnalyzeRequest:
    """Parse and validate the body, mapping every failure to ``invalid_request``."""
    try:
        payload: Any = await request.json()
    except (ValueError, UnicodeDecodeError):
        raise AppError(ErrorCode.INVALID_REQUEST) from None
    try:
        return AnalyzeRequest.model_validate(payload)
    except ValidationError:
        raise AppError(ErrorCode.INVALID_REQUEST) from None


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
    # /health route, so ours above must stay first to win the match.
    add_langgraph_fastapi_endpoint(
        app,
        LangGraphAGUIAgent(
            name="default",
            graph=build_graph(chat_model, checkpointer=MemorySaver()),
        ),
        path="/",
    )

    return app
