"""Deterministic fakes shared by the agent tests (FR32)."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

from resume_agent.domain.errors import AppError, ErrorCode
from resume_agent.fetch.ports import FetchedPage


@dataclass
class FakeFetcher:
    """In-memory offer fetcher: it never touches the network."""

    pages: dict[str, FetchedPage] = field(default_factory=dict)
    error: AppError | None = None
    name: Literal["fake"] = "fake"
    calls: list[str] = field(default_factory=list)

    async def fetch(self, url: str) -> FetchedPage:
        """Return the configured page, raise the configured error, or fail as unreachable."""
        self.calls.append(url)
        if self.error is not None:
            raise self.error
        page = self.pages.get(url)
        if page is None:
            raise AppError(ErrorCode.FETCH_UNREACHABLE)
        return page
