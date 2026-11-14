"""Translate provider exceptions into stable `AppError` codes (architecture §7.2)."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import Final

import openai

from resume_agent.domain.errors import AppError, ErrorCode

PROVIDER_ERRORS: Final[tuple[type[BaseException], ...]] = (openai.OpenAIError,)


def translate_model_errors[T](operation: Callable[[], T]) -> T:
    """Run a provider operation, mapping OpenAI errors to `AppError(model_unreachable)`.

    The original exception is dropped on purpose: an OpenAI error message can embed a key
    fragment (NFR2). The new error is raised *outside* the handler so that neither
    `__cause__` nor `__context__` keeps a reference to the original exception.
    """
    try:
        return operation()
    except PROVIDER_ERRORS:
        failure = AppError(ErrorCode.MODEL_UNREACHABLE)
    raise failure from None


async def translate_model_errors_async[T](operation: Callable[[], Awaitable[T]]) -> T:
    """Async counterpart of `translate_model_errors`."""
    try:
        return await operation()
    except PROVIDER_ERRORS:
        failure = AppError(ErrorCode.MODEL_UNREACHABLE)
    raise failure from None
