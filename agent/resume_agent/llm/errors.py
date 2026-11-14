"""Translate provider exceptions into stable `AppError` codes (architecture §7.2)."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
from typing import Final

import openai

from resume_agent.domain.errors import AppError, ErrorCode

PROVIDER_ERRORS: Final[tuple[type[BaseException], ...]] = (openai.OpenAIError,)

# langchain-openai raises a plain `ValueError` when an OpenAI-compatible provider answers
# with an error inside a 200 body (`_create_chat_result`) or with a body that is not JSON
# (non-JSON preview). OpenRouter is known to return in-body errors, and that text is
# provider-controlled, so calls to `ChatOpenAI` must translate it like any other failure.
MODEL_CALL_ERRORS: Final[tuple[type[BaseException], ...]] = (*PROVIDER_ERRORS, ValueError)


def translate_model_errors[T](
    operation: Callable[[], T],
    errors: tuple[type[BaseException], ...] = PROVIDER_ERRORS,
) -> T:
    """Run a provider operation, mapping ``errors`` to `AppError(model_unreachable)`.

    The original exception is dropped on purpose: an OpenAI error message can embed a key
    fragment (NFR2). The new error is raised *outside* the handler so that neither
    `__cause__` nor `__context__` keeps a reference to the original exception.
    """
    try:
        return operation()
    except errors:
        failure = AppError(ErrorCode.MODEL_UNREACHABLE)
    raise failure from None


async def translate_model_errors_async[T](
    operation: Callable[[], Awaitable[T]],
    errors: tuple[type[BaseException], ...] = PROVIDER_ERRORS,
) -> T:
    """Async counterpart of `translate_model_errors`."""
    try:
        return await operation()
    except errors:
        failure = AppError(ErrorCode.MODEL_UNREACHABLE)
    raise failure from None
