"""Offer fetcher backed by the Firecrawl REST API."""

from __future__ import annotations

import asyncio
import json
from collections.abc import Mapping
from typing import Final, Literal

import httpx
from pydantic import SecretStr

from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.fetch.ports import FetchedPage
from resume_agent.fetch.url_guard import GuardPolicy, resolve_allowed, url_target

FIRECRAWL_SCRAPE_URL: Final[str] = "https://api.firecrawl.dev/v2/scrape"
FIRECRAWL_TIMEOUT_S: Final[float] = 25.0
FIRECRAWL_MAX_BODY_BYTES: Final[int] = 5 * 1024 * 1024
PAYLOAD_TIMEOUT_MS: Final[int] = 20_000


class FirecrawlFetcher:
    """Firecrawl implementation, used only when a key is configured (FR14)."""

    name: Literal["firecrawl"] = "firecrawl"

    def __init__(
        self,
        api_key: SecretStr,
        *,
        client: httpx.AsyncClient | None = None,
        policy: GuardPolicy | None = None,
    ) -> None:
        self._api_key = api_key
        self._client = client
        self._policy = policy if policy is not None else GuardPolicy()

    async def fetch(self, url: str) -> FetchedPage:
        """Validate the URL, then ask Firecrawl for its Markdown."""
        try:
            host, port = url_target(url)
            await resolve_allowed(host, port, self._policy)
        except AppError:
            raise
        except Exception:
            raise AppError(ErrorCode.FETCH_UNREACHABLE) from None

        payload: dict[str, object] = {
            "url": url,
            "formats": ["markdown"],
            "onlyMainContent": True,
            "timeout": PAYLOAD_TIMEOUT_MS,
        }
        headers = {
            "Authorization": f"Bearer {self._api_key.get_secret_value()}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        }
        try:
            async with asyncio.timeout(FIRECRAWL_TIMEOUT_S):
                status, body = await self._post(payload, headers)
        except AppError:
            raise
        except (TimeoutError, httpx.TimeoutException):
            raise AppError(ErrorCode.FETCH_TIMEOUT) from None
        except (httpx.HTTPError, OSError):
            raise AppError(ErrorCode.FETCH_UNREACHABLE) from None
        except Exception:
            raise AppError(ErrorCode.FETCH_UNREACHABLE) from None

        if status in (408, 504):
            raise AppError(ErrorCode.FETCH_TIMEOUT)
        if status == 429 or status >= 500:
            raise AppError(ErrorCode.FETCH_UNREACHABLE)
        if status >= 400:
            raise AppError(ErrorCode.FETCH_EMPTY)
        return _parse_response(body, url)

    async def _post(
        self, payload: Mapping[str, object], headers: Mapping[str, str]
    ) -> tuple[int, bytes]:
        if self._client is not None:
            return await self._request(self._client, payload, headers)
        async with httpx.AsyncClient(timeout=FIRECRAWL_TIMEOUT_S, trust_env=False) as client:
            return await self._request(client, payload, headers)

    async def _request(
        self,
        client: httpx.AsyncClient,
        payload: Mapping[str, object],
        headers: Mapping[str, str],
    ) -> tuple[int, bytes]:
        async with client.stream(
            "POST",
            FIRECRAWL_SCRAPE_URL,
            json=payload,
            headers=headers,
            timeout=FIRECRAWL_TIMEOUT_S,
        ) as response:
            chunks: list[bytes] = []
            total = 0
            async for chunk in response.aiter_bytes():
                total += len(chunk)
                if total > FIRECRAWL_MAX_BODY_BYTES:
                    raise AppError(ErrorCode.FETCH_TOO_LARGE)
                chunks.append(chunk)
            return response.status_code, b"".join(chunks)


def _parse_response(body: bytes, requested_url: str) -> FetchedPage:
    try:
        payload = json.loads(body)
    except (ValueError, UnicodeDecodeError):
        raise AppError(ErrorCode.FETCH_EMPTY) from None
    if not isinstance(payload, dict) or payload.get("success") is not True:
        raise AppError(ErrorCode.FETCH_EMPTY)
    data = payload.get("data")
    if not isinstance(data, dict):
        raise AppError(ErrorCode.FETCH_EMPTY)
    markdown = data.get("markdown")
    if not isinstance(markdown, str) or not markdown.strip():
        raise AppError(ErrorCode.FETCH_EMPTY)

    final_url = requested_url
    metadata = data.get("metadata")
    if isinstance(metadata, dict):
        candidate = metadata.get("sourceURL") or metadata.get("url")
        if isinstance(candidate, str) and candidate:
            final_url = candidate
    return FetchedPage(url=final_url, markdown=markdown)
