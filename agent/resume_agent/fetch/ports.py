"""Offer retrieval port and its value objects."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal, Protocol


@dataclass(frozen=True)
class FetchedPage:
    """A page retrieved for offer extraction."""

    url: str
    """Final URL, after the validated redirects."""

    markdown: str
    """Markdown content of the page."""


class OfferFetcher(Protocol):
    """Single interface implemented by every offer fetcher (FR14)."""

    @property
    def name(self) -> Literal["crawl4ai", "firecrawl", "fake"]:
        """Name of the implementation, exposed by ``GET /health``."""
        ...

    async def fetch(self, url: str) -> FetchedPage:
        """Retrieve `url` and return its Markdown, or raise `AppError(code)`."""
        ...
