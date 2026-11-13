"""Stable business error codes and their HTTP statuses (architecture §4.4, §7.2)."""

from __future__ import annotations

from collections.abc import Mapping
from enum import StrEnum
from types import MappingProxyType
from typing import Final


class ErrorCode(StrEnum):
    """Codes shared with the front through `{"error": {"code": ...}}`."""

    INVALID_REQUEST = "invalid_request"
    URL_SCHEME_NOT_ALLOWED = "url_scheme_not_allowed"
    URL_HOST_NOT_ALLOWED = "url_host_not_allowed"
    FETCH_UNREACHABLE = "fetch_unreachable"
    FETCH_TIMEOUT = "fetch_timeout"
    FETCH_TOO_LARGE = "fetch_too_large"
    FETCH_EMPTY = "fetch_empty"
    TEXT_EMPTY = "text_empty"
    TEXT_TOO_LONG = "text_too_long"
    MODEL_NOT_CONFIGURED = "model_not_configured"
    MODEL_UNREACHABLE = "model_unreachable"
    MODEL_INVALID_RESPONSE = "model_invalid_response"
    AGENT_UNREACHABLE = "agent_unreachable"


HTTP_STATUS_BY_CODE: Final[Mapping[ErrorCode, int]] = MappingProxyType(
    {
        ErrorCode.INVALID_REQUEST: 400,
        ErrorCode.URL_SCHEME_NOT_ALLOWED: 422,
        ErrorCode.URL_HOST_NOT_ALLOWED: 422,
        ErrorCode.FETCH_UNREACHABLE: 502,
        ErrorCode.FETCH_TIMEOUT: 504,
        ErrorCode.FETCH_TOO_LARGE: 422,
        ErrorCode.FETCH_EMPTY: 422,
        ErrorCode.TEXT_EMPTY: 400,
        ErrorCode.TEXT_TOO_LONG: 400,
        ErrorCode.MODEL_NOT_CONFIGURED: 503,
        ErrorCode.MODEL_UNREACHABLE: 502,
        ErrorCode.MODEL_INVALID_RESPONSE: 502,
        ErrorCode.AGENT_UNREACHABLE: 502,
    }
)


class AppError(Exception):
    """Single business exception; `str(err)` is exactly the error code."""

    code: ErrorCode

    def __init__(self, code: ErrorCode | str) -> None:
        self.code = ErrorCode(code)
        super().__init__(self.code.value)

    def __str__(self) -> str:
        return self.code.value


def http_status(code: ErrorCode) -> int:
    """HTTP status associated with an error code by architecture §4.4."""
    return HTTP_STATUS_BY_CODE[code]
