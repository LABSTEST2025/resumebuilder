"""Parse the model reply into validated key points (FR17, architecture §7.2)."""

from __future__ import annotations

import json
import re

from pydantic import ValidationError

from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.domain.offer import KeyPoints

# The model is asked for a bare JSON object, but models commonly wrap it in a fence.
_FENCED = re.compile(r"^```[A-Za-z0-9_-]*\s*\n?(.*?)\n?```$", re.DOTALL)


def _strip_code_fence(text: str) -> str:
    match = _FENCED.match(text)
    return match.group(1).strip() if match is not None else text


def parse_key_points(reply: str) -> KeyPoints:
    """Validate the model reply, or raise ``model_invalid_response``.

    Any unreadable or non-conforming reply is a ``model_invalid_response``: the
    front only sees a stable code, never the model output (NFR2, architecture §7.2).
    """
    candidate = _strip_code_fence(reply.strip())
    try:
        decoded = json.loads(candidate)
    except (TypeError, ValueError):
        raise AppError(ErrorCode.MODEL_INVALID_RESPONSE) from None
    if not isinstance(decoded, dict):
        raise AppError(ErrorCode.MODEL_INVALID_RESPONSE)
    try:
        return KeyPoints.model_validate(decoded)
    except ValidationError:
        raise AppError(ErrorCode.MODEL_INVALID_RESPONSE) from None
