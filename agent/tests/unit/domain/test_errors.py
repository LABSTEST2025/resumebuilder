"""Tests of the shared business error contract."""

from __future__ import annotations

import pytest

from resume_agent.domain.errors import (
    HTTP_STATUS_BY_CODE,
    AppError,
    ErrorCode,
    http_status,
)


def test_every_error_code_has_an_http_status() -> None:
    assert set(HTTP_STATUS_BY_CODE) == set(ErrorCode)
    assert all(isinstance(status, int) for status in HTTP_STATUS_BY_CODE.values())


@pytest.mark.parametrize(
    ("code", "status"),
    [
        (ErrorCode.INVALID_REQUEST, 400),
        (ErrorCode.URL_SCHEME_NOT_ALLOWED, 422),
        (ErrorCode.URL_HOST_NOT_ALLOWED, 422),
        (ErrorCode.FETCH_UNREACHABLE, 502),
        (ErrorCode.FETCH_TIMEOUT, 504),
        (ErrorCode.FETCH_TOO_LARGE, 422),
        (ErrorCode.FETCH_EMPTY, 422),
        (ErrorCode.TEXT_EMPTY, 400),
        (ErrorCode.TEXT_TOO_LONG, 400),
        (ErrorCode.MODEL_NOT_CONFIGURED, 503),
        (ErrorCode.MODEL_UNREACHABLE, 502),
        (ErrorCode.MODEL_INVALID_RESPONSE, 502),
        (ErrorCode.AGENT_UNREACHABLE, 502),
    ],
)
def test_http_status_map_matches_architecture(code: ErrorCode, status: int) -> None:
    assert http_status(code) == status


def test_app_error_str_is_exactly_the_code() -> None:
    error = AppError(ErrorCode.FETCH_TIMEOUT)
    assert str(error) == "fetch_timeout"
    assert str(error) == ErrorCode.FETCH_TIMEOUT
    assert error.code is ErrorCode.FETCH_TIMEOUT


def test_app_error_accepts_a_code_string() -> None:
    error = AppError("url_host_not_allowed")
    assert error.code is ErrorCode.URL_HOST_NOT_ALLOWED
    assert str(error) == "url_host_not_allowed"


def test_app_error_rejects_an_unknown_code() -> None:
    with pytest.raises(ValueError):
        AppError("not_a_code")
