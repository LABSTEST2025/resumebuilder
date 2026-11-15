"""Provider errors become `AppError(model_unreachable)` without the original message (NFR2)."""

from __future__ import annotations

from collections.abc import AsyncIterator, Callable, Iterator
from typing import Any, ClassVar, NoReturn
from uuid import UUID

import openai
import pytest
from langchain_core.callbacks import BaseCallbackHandler
from langchain_core.outputs import ChatGenerationChunk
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


class _FakeRawResponse:
    """Minimal `with_raw_response` result: `parse()` returns the provider body verbatim."""

    def __init__(self, body: object) -> None:
        self._body = body

    def parse(self) -> object:
        return self._body


class _FakeCompletions:
    """Stand-in for the sync `chat.completions` resource, so no network is touched."""

    def __init__(self, body: object) -> None:
        self._body = body

    @property
    def with_raw_response(self) -> _FakeCompletions:
        return self

    def create(self, **kwargs: object) -> _FakeRawResponse:
        del kwargs
        return _FakeRawResponse(self._body)


def _build_openrouter_model(*, client: object | None = None) -> OpenRouterChatModel:
    return OpenRouterChatModel(
        model="lumen/model",
        base_url="http://provider.test/v1",
        api_key=SECRET,
        timeout=60,
        max_retries=1,
        client=client,
        model_kwargs={"parallel_tool_calls": False},
    )


def test_generate_translates_malformed_response_errors(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """A provider error inside a 200 body is a plain `ValueError` (OpenRouter, NFR2)."""

    def malformed(self: ChatOpenAI, response: object, generation_info: object = None) -> NoReturn:
        del self, response, generation_info
        raise ValueError(f"Provider error body: invalid key {SECRET}")

    monkeypatch.setattr(ChatOpenAI, "_create_chat_result", malformed)
    with pytest.raises(AppError) as error:
        _build_openrouter_model(client=_FakeCompletions({})).invoke("Bonjour")
    _assert_no_leak(error.value)


def _raise_malformed_response_while_streaming(
    self: ChatOpenAI,
    *args: object,
    **kwargs: object,
) -> Iterator[ChatGenerationChunk]:
    del self, args, kwargs
    yield from ()
    raise ValueError(f"Unexpected non-JSON response: {SECRET}")


def test_stream_translates_malformed_response_errors(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(ChatOpenAI, "_stream", _raise_malformed_response_while_streaming)
    with pytest.raises(AppError) as error:
        list(_build_openrouter_model().stream("Bonjour"))
    _assert_no_leak(error.value)


async def _raise_malformed_response_while_streaming_async(
    self: ChatOpenAI,
    *args: object,
    **kwargs: object,
) -> AsyncIterator[ChatGenerationChunk]:
    del self, args, kwargs
    for chunk in ():
        yield chunk
    raise ValueError(f"Unexpected non-JSON response: {SECRET}")


async def test_astream_translates_malformed_response_errors(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(ChatOpenAI, "_astream", _raise_malformed_response_while_streaming_async)
    with pytest.raises(AppError) as error:
        async for _chunk in _build_openrouter_model().astream("Bonjour"):
            pass
    _assert_no_leak(error.value)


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


async def _raise_malformed_response_async(
    self: ChatOpenAI,
    messages: object,
    stop: object = None,
    run_manager: object = None,
    **kwargs: object,
) -> NoReturn:
    del self, messages, stop, run_manager, kwargs
    raise ValueError(f"Provider error body: invalid key {SECRET}")


async def test_agenerate_translates_malformed_response_errors(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """The async path AG-UI uses must translate in-body errors too (finding #106)."""

    monkeypatch.setattr(ChatOpenAI, "_agenerate", _raise_malformed_response_async)
    with pytest.raises(AppError) as error:
        await _build_openrouter_model().ainvoke("Bonjour")
    _assert_no_leak(error.value)


def _raise_provider_error_while_streaming(
    self: ChatOpenAI,
    *args: object,
    **kwargs: object,
) -> Iterator[ChatGenerationChunk]:
    del self, args, kwargs
    yield from ()
    raise _authentication_error()


async def _raise_provider_error_while_streaming_async(
    self: ChatOpenAI,
    *args: object,
    **kwargs: object,
) -> AsyncIterator[ChatGenerationChunk]:
    del self, args, kwargs
    for chunk in ():
        yield chunk
    raise openai.APIConnectionError(message=f"bad key {SECRET}", request=object())


def test_stream_translates_openai_errors(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(ChatOpenAI, "_stream", _raise_provider_error_while_streaming)
    with pytest.raises(AppError) as error:
        list(_build_openrouter_model().stream("Bonjour"))
    _assert_no_leak(error.value)


async def test_astream_translates_openai_errors(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(ChatOpenAI, "_astream", _raise_provider_error_while_streaming_async)
    with pytest.raises(AppError) as error:
        async for _chunk in _build_openrouter_model().astream("Bonjour"):
            pass
    _assert_no_leak(error.value)


class _StreamingHandler(BaseCallbackHandler):
    """Minimal streaming callback handler, enough for `_should_stream` (§4.6 paths)."""

    def tap_output_iter(self, run_id: UUID, output: Iterator[Any]) -> Iterator[Any]:
        del run_id
        return output

    def tap_output_aiter(self, run_id: UUID, output: AsyncIterator[Any]) -> AsyncIterator[Any]:
        del run_id
        return output


async def test_ainvoke_with_a_streaming_handler_translates_openai_errors(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(ChatOpenAI, "_astream", _raise_provider_error_while_streaming_async)
    model = _build_openrouter_model()
    with pytest.raises(AppError) as error:
        await model.ainvoke("Bonjour", config={"callbacks": [_StreamingHandler()]})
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
