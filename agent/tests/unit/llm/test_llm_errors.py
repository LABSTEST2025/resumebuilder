"""Provider errors become `AppError(model_unreachable)` without the original message (NFR2)."""

from __future__ import annotations

from collections.abc import Callable
from typing import ClassVar, NoReturn

import openai
import pytest
from langchain_openai import ChatOpenAI

from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.llm.errors import translate_model_errors, translate_model_errors_async
from resume_agent.llm.factory import OpenRouterChatModel

SECRET = "test-openrouter-key"


def _authentication_error() -> openai.APIError:
    return openai.APIError(
        f"Incorrect API key provided: {SECRET}.",
        object(),
        body=None,
    )


def _assert_no_leak(error: AppError) -> None:
    assert error.code == ErrorCode.MODEL_UNREACHABLE
    assert str(error) == "model_unreachable"
    assert SECRET not in str(error)
    assert SECRET not in repr(error)
    assert error.__cause__ is None
    assert error.__context__ is None
    assert error.__suppress_context__ is True


def test_sync_provider_error_is_translated_without_the_original_message() -> None:
    def fail() -> NoReturn:
        raise _authentication_error()

    with pytest.raises(AppError) as error:
        translate_model_errors(fail)
    _assert_no_leak(error.value)


async def test_async_provider_error_is_translated_without_the_original_message() -> None:
    async def fail() -> NoReturn:
        raise openai.APIConnectionError(message=f"bad key {SECRET}", request=object())

    with pytest.raises(AppError) as error:
        await translate_model_errors_async(fail)
    _assert_no_leak(error.value)


def test_unrelated_errors_are_not_swallowed() -> None:
    def fail() -> NoReturn:
        raise ValueError("programming error")

    with pytest.raises(ValueError, match="programming error"):
        translate_model_errors(fail)


def test_successful_operation_returns_its_value() -> None:
    assert translate_model_errors(lambda: 42) == 42


async def test_successful_async_operation_returns_its_value() -> None:
    async def operation() -> str:
        return "ok"

    assert await translate_model_errors_async(operation) == "ok"


def _build_openrouter_model() -> OpenRouterChatModel:
    return OpenRouterChatModel(
        model="lumen/model",
        base_url="http://provider.test/v1",
        api_key=SECRET,
        timeout=60,
        max_retries=1,
        model_kwargs={"parallel_tool_calls": False},
    )


def test_generate_translates_openai_errors(monkeypatch: pytest.MonkeyPatch) -> None:
    def boom(
        self: ChatOpenAI,
        messages: object,
        stop: object = None,
        run_manager: object = None,
        **kwargs: object,
    ) -> NoReturn:
        del self, messages, stop, run_manager, kwargs
        raise _authentication_error()

    monkeypatch.setattr(ChatOpenAI, "_generate", boom)
    with pytest.raises(AppError) as error:
        _build_openrouter_model().invoke("Bonjour")
    _assert_no_leak(error.value)


async def test_agenerate_translates_openai_errors(monkeypatch: pytest.MonkeyPatch) -> None:
    async def boom(
        self: ChatOpenAI,
        messages: object,
        stop: object = None,
        run_manager: object = None,
        **kwargs: object,
    ) -> NoReturn:
        del self, messages, stop, run_manager, kwargs
        raise openai.APIConnectionError(message=f"bad key {SECRET}", request=object())

    monkeypatch.setattr(ChatOpenAI, "_agenerate", boom)
    with pytest.raises(AppError) as error:
        await _build_openrouter_model().ainvoke("Bonjour")
    _assert_no_leak(error.value)


def test_translation_sees_every_openai_error() -> None:
    class FakeResponse:
        request = object()
        status_code = 429
        headers: ClassVar[dict[str, str]] = {}

    errors: list[Callable[[], NoReturn]] = [
        lambda: _raise(openai.OpenAIError(f"key {SECRET}")),
        lambda: _raise(openai.APIConnectionError(message=f"key {SECRET}", request=object())),
        lambda: _raise(openai.RateLimitError(f"key {SECRET}", response=FakeResponse(), body=None)),
    ]
    for fail in errors:
        with pytest.raises(AppError) as error:
            translate_model_errors(fail)
        _assert_no_leak(error.value)


def _raise(exception: BaseException) -> NoReturn:
    raise exception
