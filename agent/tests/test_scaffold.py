"""Smoke tests: every scaffolded module imports and carries a docstring."""

import importlib

import pytest

SKELETON_MODULES = (
    "resume_agent",
    "resume_agent.config",
    "resume_agent.domain",
    "resume_agent.llm",
    "resume_agent.fetch",
    "resume_agent.fetch.ports",
    "resume_agent.fetch.url_guard",
    "resume_agent.fetch.safe_http",
    "resume_agent.fetch.crawl4ai_fetcher",
    "resume_agent.fetch.firecrawl_fetcher",
    "resume_agent.fetch.select",
    "resume_agent.extraction",
    "resume_agent.chat",
    "resume_agent.api",
)


@pytest.mark.parametrize("module_name", SKELETON_MODULES)
def test_skeleton_module_imports(module_name: str) -> None:
    module = importlib.import_module(module_name)
    assert module.__doc__
