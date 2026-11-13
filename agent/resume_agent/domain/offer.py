"""Pydantic mirror of the shared offer contract (T-DOMAIN ⇄ P-DOMAIN)."""

from __future__ import annotations

from typing import Annotated, Final, Literal
from urllib.parse import urlsplit

from pydantic import Field, field_validator

from resume_agent.domain.cv import CamelModel

MAX_OFFER_CONTENT_LENGTH: Final[int] = 50_000


class KeyPoints(CamelModel):
    job_title: str | None
    company: str | None
    location: str | None
    contract_type: str | None
    missions: list[str]
    required_skills: list[str]
    preferred_skills: list[str]
    keywords: list[str]
    cv_highlights: list[str]


class UrlOfferSource(CamelModel):
    kind: Literal["url"]
    url: str

    @field_validator("url")
    @classmethod
    def _validate_url(cls, value: str) -> str:
        parsed = urlsplit(value)
        if parsed.scheme not in {"http", "https"} or not parsed.netloc:
            raise ValueError("offer source URL must be an absolute http(s) URL")
        return value


class TextOfferSource(CamelModel):
    kind: Literal["text"]


OfferSource = Annotated[UrlOfferSource | TextOfferSource, Field(discriminator="kind")]


class ActiveOffer(CamelModel):
    id: str
    source: OfferSource
    analyzed_at: str
    content: str = Field(max_length=MAX_OFFER_CONTENT_LENGTH)
    truncated: bool
    cv_was_empty: bool
    key_points: KeyPoints
