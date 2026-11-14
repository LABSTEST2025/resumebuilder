"""Chat model factory for OpenRouter, the fake model and the unconfigured model (§4.6)."""

from __future__ import annotations

import functools
import logging
from collections.abc import Callable, Sequence
from typing import Any, Final

from langchain_core.callbacks import AsyncCallbackManagerForLLMRun, CallbackManagerForLLMRun
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import BaseMessage
from langchain_core.outputs import ChatResult
from langchain_core.tools import BaseTool
from langchain_openai import ChatOpenAI

from resume_agent.config import FAKE_MODEL_MESSAGE, Settings
from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.llm.errors import translate_model_errors, translate_model_errors_async
from resume_agent.llm.fake import FakeChatModel

logger = logging.getLogger(__name__)

MODEL_TIMEOUT_SECONDS: Final[int] = 60
MODEL_MAX_RETRIES: Final[int] = 1
PARALLEL_TOOL_CALLS: Final[bool] = False


class UnconfiguredChatModel(BaseChatModel):
    """Model reporting a missing key instead of calling any provider (NFR3)."""

    @property
    def _llm_type(self) -> str:
        return "unconfigured"

    def bind_tools(
        self,
        tools: Sequence[dict[str, Any] | type | Callable[..., Any] | BaseTool],
        *,
        tool_choice: str | None = None,
        **kwargs: Any,
    ) -> UnconfiguredChatModel:
        del tools, tool_choice, kwargs
        return self

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: CallbackManagerForLLMRun | None = None,
        **kwargs: Any,
    ) -> ChatResult:
        del messages, stop, run_manager, kwargs
        raise AppError(ErrorCode.MODEL_NOT_CONFIGURED)

    async def _agenerate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        **kwargs: Any,
    ) -> ChatResult:
        del messages, stop, run_manager, kwargs
        raise AppError(ErrorCode.MODEL_NOT_CONFIGURED)


class OpenRouterChatModel(ChatOpenAI):
    """`ChatOpenAI` whose provider errors never leak their original message (NFR2)."""

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: CallbackManagerForLLMRun | None = None,
        **kwargs: Any,
    ) -> ChatResult:
        operation = functools.partial(
            super()._generate,
            messages,
            stop=stop,
            run_manager=run_manager,
            **kwargs,
        )
        return translate_model_errors(operation)

    async def _agenerate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        **kwargs: Any,
    ) -> ChatResult:
        operation = functools.partial(
            super()._agenerate,
            messages,
            stop=stop,
            run_manager=run_manager,
            **kwargs,
        )
        return await translate_model_errors_async(operation)


def build_chat_model(settings: Settings) -> BaseChatModel:
    """Select the fake model, the unconfigured model, or an OpenRouter `ChatOpenAI`."""
    if settings.llm_mode == "fake":
        logger.info(FAKE_MODEL_MESSAGE)
        return FakeChatModel()
    if settings.openrouter_api_key is None:
        return UnconfiguredChatModel()
    return OpenRouterChatModel(
        model=settings.openrouter_model,
        base_url=settings.openrouter_base_url,
        api_key=settings.openrouter_api_key.get_secret_value(),
        timeout=MODEL_TIMEOUT_SECONDS,
        max_retries=MODEL_MAX_RETRIES,
        model_kwargs={"parallel_tool_calls": PARALLEL_TOOL_CALLS},
    )
