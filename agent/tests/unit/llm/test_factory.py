"""Model factory: fake, unconfigured and OpenRouter paths (architecture §4.6, NFR3)."""

from __future__ import annotations

import pytest
from langchain_openai import ChatOpenAI

from resume_agent.config import Settings
from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.llm.factory import (
    MODEL_MAX_RETRIES,
    MODEL_TIMEOUT_SECONDS,
    OpenRouterChatModel,
    UnconfiguredChatModel,
    build_chat_model,
)
from resume_agent.llm.fake import FakeChatModel


def _settings(**environment: str) -> Settings:
    return Settings.from_env(environment)


def test_fake_mode_returns_the_fake_model() -> None:
    model = build_chat_model(_settings(LLM_MODE="fake"))
    assert isinstance(model, FakeChatModel)


def test_fake_mode_wins_over_a_configured_key() -> None:
    model = build_chat_model(_settings(LLM_MODE="fake", OPENROUTER_API_KEY="test-openrouter-key"))
    assert isinstance(model, FakeChatModel)


def test_missing_key_returns_the_unconfigured_model() -> None:
    model = build_chat_model(_settings(LLM_MODE="openrouter", OPENROUTER_API_KEY=""))
    assert isinstance(model, UnconfiguredChatModel)


def test_unconfigured_model_raises_model_not_configured() -> None:
    model = UnconfiguredChatModel()
    with pytest.raises(AppError) as error:
        model.invoke("Bonjour")
    assert error.value.code == ErrorCode.MODEL_NOT_CONFIGURED
    assert str(error.value) == "model_not_configured"


async def test_unconfigured_model_raises_model_not_configured_when_awaited() -> None:
    with pytest.raises(AppError) as error:
        await UnconfiguredChatModel().ainvoke("Bonjour")
    assert error.value.code == ErrorCode.MODEL_NOT_CONFIGURED


def test_unconfigured_model_bind_tools_returns_itself() -> None:
    model = UnconfiguredChatModel()
    assert model.bind_tools([]) is model


def test_openrouter_model_is_a_chatopenai_with_the_expected_settings() -> None:
    model = build_chat_model(
        _settings(
            LLM_MODE="openrouter",
            OPENROUTER_API_KEY="test-openrouter-key",
            OPENROUTER_MODEL="lumen/model",
            OPENROUTER_BASE_URL="http://provider.test/v1",
        )
    )
    assert isinstance(model, ChatOpenAI)
    assert isinstance(model, OpenRouterChatModel)
    assert model.model_name == "lumen/model"
    assert model.openai_api_base == "http://provider.test/v1"
    assert model.request_timeout == MODEL_TIMEOUT_SECONDS
    assert model.max_retries == MODEL_MAX_RETRIES
    assert model.model_kwargs["parallel_tool_calls"] is False


def test_openrouter_model_does_not_touch_the_network_at_build_time() -> None:
    # The autouse guard in conftest.py fails any socket or DNS access, so reaching this
    # assertion proves that building the model performs no call.
    model = build_chat_model(
        _settings(LLM_MODE="openrouter", OPENROUTER_API_KEY="test-openrouter-key")
    )
    assert isinstance(model, ChatOpenAI)
