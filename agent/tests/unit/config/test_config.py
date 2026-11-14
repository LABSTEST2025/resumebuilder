"""Unit tests for the agent configuration."""

import logging

import pytest
from pydantic import ValidationError

from resume_agent.config import (
    FAKE_MODEL_MESSAGE,
    FETCHER_CRAWL4AI_MESSAGE,
    FETCHER_FIRECRAWL_MESSAGE,
    LOCALHOST_MESSAGE,
    PRIVACY_DEFAULTS,
    WARNING_MISSING_KEY_MESSAGE,
    Settings,
    apply_privacy_defaults,
    startup_messages,
)


def _texts(settings: Settings) -> list[str]:
    return [text for _, text in startup_messages(settings)]


def test_from_env_reads_the_expected_values() -> None:
    settings = Settings.from_env(
        {
            "LLM_MODE": "fake",
            "OPENROUTER_API_KEY": "test-openrouter-key",
            "OPENROUTER_MODEL": "local/model",
            "OPENROUTER_BASE_URL": "http://127.0.0.1:8000/v1",
            "FIRECRAWL_API_KEY": "fc-test-key",
            "OFFER_FETCH_ALLOW_LOCALHOST": "1",
            "AGENT_PORT": "8210",
        }
    )
    assert settings.llm_mode == "fake"
    assert settings.openrouter_api_key is not None
    assert settings.openrouter_api_key.get_secret_value() == "test-openrouter-key"
    assert settings.openrouter_model == "local/model"
    assert settings.openrouter_base_url == "http://127.0.0.1:8000/v1"
    assert settings.firecrawl_api_key is not None
    assert settings.firecrawl_api_key.get_secret_value() == "fc-test-key"
    assert settings.offer_fetch_allow_localhost is True
    assert settings.agent_port == 8210


def test_from_env_uses_defaults_and_treats_empty_keys_as_absent() -> None:
    settings = Settings.from_env({"OPENROUTER_API_KEY": "", "FIRECRAWL_API_KEY": ""})
    assert settings.llm_mode == "openrouter"
    assert settings.openrouter_api_key is None
    assert settings.openrouter_model == "openai/gpt-5.5"
    assert settings.openrouter_base_url == "https://openrouter.ai/api/v1"
    assert settings.firecrawl_api_key is None
    assert settings.offer_fetch_allow_localhost is False
    assert settings.agent_port == 8123


def test_from_env_rejects_an_unknown_llm_mode() -> None:
    with pytest.raises(ValidationError):
        Settings.from_env({"LLM_MODE": "unknown"})


def test_from_env_rejects_an_invalid_port() -> None:
    with pytest.raises(ValidationError):
        Settings.from_env({"AGENT_PORT": "not-a-port"})


def test_settings_is_immutable() -> None:
    settings = Settings.from_env({})
    with pytest.raises(ValidationError):
        settings.llm_mode = "fake"


def test_repr_and_str_mask_both_keys() -> None:
    settings = Settings.from_env(
        {
            "OPENROUTER_API_KEY": "test-openrouter-key",
            "FIRECRAWL_API_KEY": "fc-test-key",
        }
    )
    for rendered in (repr(settings), str(settings)):
        assert "test-openrouter-key" not in rendered
        assert "fc-test-key" not in rendered
        assert "**********" in rendered


def test_startup_messages_never_contain_key_values() -> None:
    settings = Settings.from_env(
        {
            "OPENROUTER_API_KEY": "test-openrouter-key",
            "FIRECRAWL_API_KEY": "fc-test-key",
        }
    )
    messages = _texts(settings)
    assert messages
    for message in messages:
        assert "test-openrouter-key" not in message
        assert "fc-test-key" not in message


def test_startup_messages_warn_when_openrouter_key_is_missing() -> None:
    settings = Settings.from_env({"LLM_MODE": "openrouter"})
    assert (logging.WARNING, WARNING_MISSING_KEY_MESSAGE) in startup_messages(settings)


def test_startup_messages_log_the_missing_key_warning_at_warning_level() -> None:
    settings = Settings.from_env({"LLM_MODE": "openrouter"})
    levels = [
        level for level, text in startup_messages(settings) if text == WARNING_MISSING_KEY_MESSAGE
    ]
    assert levels == [logging.WARNING]


def test_startup_messages_log_every_other_message_at_info_level() -> None:
    settings = Settings.from_env(
        {
            "LLM_MODE": "fake",
            "FIRECRAWL_API_KEY": "fc-test-key",
            "OFFER_FETCH_ALLOW_LOCALHOST": "1",
        }
    )
    assert [level for level, _ in startup_messages(settings)] == [logging.INFO] * 3


def test_startup_messages_do_not_warn_when_fake_mode_is_active() -> None:
    settings = Settings.from_env({"LLM_MODE": "fake"})
    assert WARNING_MISSING_KEY_MESSAGE not in _texts(settings)


def test_startup_messages_report_crawl4ai_when_firecrawl_is_absent() -> None:
    settings = Settings.from_env({"LLM_MODE": "fake"})
    assert FETCHER_CRAWL4AI_MESSAGE in _texts(settings)


def test_startup_messages_report_firecrawl_when_firecrawl_is_present() -> None:
    settings = Settings.from_env({"LLM_MODE": "fake", "FIRECRAWL_API_KEY": "fc-test-key"})
    assert FETCHER_FIRECRAWL_MESSAGE in _texts(settings)


def test_startup_messages_report_the_fake_model() -> None:
    settings = Settings.from_env({"LLM_MODE": "fake"})
    assert FAKE_MODEL_MESSAGE in _texts(settings)


def test_startup_messages_report_the_localhost_option() -> None:
    settings = Settings.from_env({"LLM_MODE": "fake", "OFFER_FETCH_ALLOW_LOCALHOST": "1"})
    assert LOCALHOST_MESSAGE in _texts(settings)


def test_startup_messages_do_not_report_localhost_by_default() -> None:
    settings = Settings.from_env({"LLM_MODE": "fake"})
    assert LOCALHOST_MESSAGE not in _texts(settings)


def test_startup_messages_for_openrouter_without_a_key() -> None:
    settings = Settings.from_env({"LLM_MODE": "openrouter"})
    assert _texts(settings) == [
        WARNING_MISSING_KEY_MESSAGE,
        FETCHER_CRAWL4AI_MESSAGE,
    ]


def test_startup_messages_for_fake_without_a_key() -> None:
    settings = Settings.from_env({"LLM_MODE": "fake"})
    assert _texts(settings) == [
        FETCHER_CRAWL4AI_MESSAGE,
        FAKE_MODEL_MESSAGE,
    ]


def test_startup_messages_for_openrouter_with_keys_and_localhost() -> None:
    settings = Settings.from_env(
        {
            "LLM_MODE": "openrouter",
            "OPENROUTER_API_KEY": "test-openrouter-key",
            "FIRECRAWL_API_KEY": "fc-test-key",
            "OFFER_FETCH_ALLOW_LOCALHOST": "1",
        }
    )
    assert _texts(settings) == [
        FETCHER_FIRECRAWL_MESSAGE,
        LOCALHOST_MESSAGE,
    ]


def test_startup_messages_for_fake_with_firecrawl_and_localhost() -> None:
    settings = Settings.from_env(
        {
            "LLM_MODE": "fake",
            "FIRECRAWL_API_KEY": "fc-test-key",
            "OFFER_FETCH_ALLOW_LOCALHOST": "1",
        }
    )
    assert _texts(settings) == [
        FETCHER_FIRECRAWL_MESSAGE,
        FAKE_MODEL_MESSAGE,
        LOCALHOST_MESSAGE,
    ]


def test_apply_privacy_defaults_sets_the_five_variables() -> None:
    environ: dict[str, str] = {}
    apply_privacy_defaults(environ)
    assert environ == dict(PRIVACY_DEFAULTS)


def test_apply_privacy_defaults_keeps_existing_values() -> None:
    environ = {"LANGSMITH_TRACING": "true", "CUSTOM": "keep"}
    apply_privacy_defaults(environ)
    assert environ["LANGSMITH_TRACING"] == "true"
    assert environ["CUSTOM"] == "keep"
    assert environ["COPILOTKIT_TELEMETRY_DISABLED"] == "true"
    assert environ["CRAWL4AI_NO_CLOUD_NOTICE"] == "1"
    assert environ["LANGCHAIN_TRACING_V2"] == "false"
    assert environ["ANONYMIZED_TELEMETRY"] == "false"


def test_privacy_defaults_has_the_five_variables() -> None:
    assert set(PRIVACY_DEFAULTS) == {
        "COPILOTKIT_TELEMETRY_DISABLED",
        "CRAWL4AI_NO_CLOUD_NOTICE",
        "LANGSMITH_TRACING",
        "LANGCHAIN_TRACING_V2",
        "ANONYMIZED_TELEMETRY",
    }
