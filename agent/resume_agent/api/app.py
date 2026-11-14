"""FastAPI application of the agent."""

from __future__ import annotations

from fastapi import FastAPI
from langchain_core.language_models import BaseChatModel

from resume_agent.config import Settings


def _fetcher_name(settings: Settings) -> str:
    """Return the name of the fetcher selected by the settings."""
    return "firecrawl" if settings.firecrawl_api_key else "crawl4ai"


def create_app(
    settings: Settings,
    *,
    model: BaseChatModel | None = None,
    fetcher: object | None = None,
) -> FastAPI:
    """Create the agent app with only the health endpoint."""
    del model, fetcher
    app = FastAPI(
        title="Atelier CV agent",
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )

    @app.get("/health")
    def health() -> dict[str, str]:
        """Return the health status without any secret."""
        return {
            "status": "ok",
            "llmMode": settings.llm_mode,
            "fetcher": _fetcher_name(settings),
        }

    return app
