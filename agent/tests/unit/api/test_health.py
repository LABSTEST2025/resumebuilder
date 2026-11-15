"""Unit tests for the agent health endpoint."""

from fastapi.testclient import TestClient

from resume_agent.api.app import create_app
from resume_agent.config import Settings
from resume_agent.llm.fake import FakeChatModel
from tests.fakes import FakeFetcher


def _client(settings: Settings) -> TestClient:
    return TestClient(create_app(settings), base_url="http://127.0.0.1:8123")


def test_health_stays_reachable_from_a_foreign_host() -> None:
    """Health checks are not a model sink, so the loopback guard skips them (#109)."""
    settings = Settings.from_env({"LLM_MODE": "fake"})
    response = _client(settings).get("/health", headers={"host": "attacker.example:8123"})
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_health_reports_fake_and_crawl4ai_without_secrets() -> None:
    settings = Settings.from_env(
        {
            "LLM_MODE": "fake",
            "OPENROUTER_API_KEY": "test-openrouter-key",
            "FIRECRAWL_API_KEY": "",
        }
    )
    response = _client(settings).get("/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "llmMode": "fake",
        "fetcher": "crawl4ai",
    }
    body = response.text
    assert "test-openrouter-key" not in body
    assert "OPENROUTER_API_KEY" not in body
    assert "FIRECRAWL_API_KEY" not in body


def test_health_reports_openrouter_and_crawl4ai() -> None:
    settings = Settings.from_env(
        {
            "LLM_MODE": "openrouter",
            "OPENROUTER_API_KEY": "test-openrouter-key",
            "FIRECRAWL_API_KEY": "",
        }
    )
    response = _client(settings).get("/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "llmMode": "openrouter",
        "fetcher": "crawl4ai",
    }


def test_health_reports_openrouter_and_firecrawl() -> None:
    settings = Settings.from_env(
        {
            "LLM_MODE": "openrouter",
            "OPENROUTER_API_KEY": "test-openrouter-key",
            "FIRECRAWL_API_KEY": "fc-test-key",
        }
    )
    response = _client(settings).get("/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "llmMode": "openrouter",
        "fetcher": "firecrawl",
    }
    body = response.text
    assert "fc-test-key" not in body
    assert "test-openrouter-key" not in body


def test_health_reports_fake_and_firecrawl() -> None:
    settings = Settings.from_env({"LLM_MODE": "fake", "FIRECRAWL_API_KEY": "fc-test-key"})
    response = _client(settings).get("/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "llmMode": "fake",
        "fetcher": "firecrawl",
    }


def test_create_app_accepts_injected_dependencies() -> None:
    settings = Settings.from_env({"LLM_MODE": "fake"})
    app = create_app(settings, model=FakeChatModel(), fetcher=FakeFetcher())
    response = TestClient(app, base_url="http://127.0.0.1:8123").get("/health")
    assert response.status_code == 200
    assert response.json()["llmMode"] == "fake"


def test_create_app_exposes_health_analysis_and_agui_routes() -> None:
    settings = Settings.from_env({"LLM_MODE": "fake"})
    app = create_app(settings, model=FakeChatModel(), fetcher=FakeFetcher())
    assert {route.path for route in app.routes} == {"/", "/health", "/offer/analyze"}
