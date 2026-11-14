"""Chat agent state and safe reads from the AG-UI state copy (FR20, FR25)."""

from __future__ import annotations

from collections.abc import Mapping
from types import MappingProxyType
from typing import Any, Final

from langchain.agents import AgentState as BaseAgentState

from resume_agent.domain.cv import Cv
from resume_agent.domain.empty import is_cv_empty as is_cv_empty
from resume_agent.domain.offer import ActiveOffer


class AgentState(BaseAgentState):
    """State sent by the browser: the CV and the active offer, never written here."""

    cv: dict[str, Any]
    offer: dict[str, Any] | None


_EMPTY_CV_DATA: Final[Mapping[str, Any]] = MappingProxyType(
    {
        "personal": {
            "fullName": "",
            "title": "",
            "email": "",
            "phone": "",
            "city": "",
            "links": [],
        },
        "summary": "",
        "experiences": [],
        "educations": [],
        "skillCategories": [],
        "languages": [],
        "projects": [],
    }
)


def empty_cv() -> Cv:
    """The CV used when the state carries no valid CV (mirror of the client model)."""
    return Cv.model_validate(dict(_EMPTY_CV_DATA))


def parse_cv(value: object) -> Cv:
    """Validate the state CV; an absent or invalid value is treated as an empty CV."""
    if isinstance(value, Cv):
        return value
    if isinstance(value, Mapping):
        try:
            return Cv.model_validate(dict(value))
        except (TypeError, ValueError):
            return empty_cv()
    return empty_cv()


def parse_offer(value: object) -> ActiveOffer | None:
    """Validate the state offer; an absent or invalid value means no active offer."""
    if isinstance(value, ActiveOffer):
        return value
    if isinstance(value, Mapping):
        try:
            return ActiveOffer.model_validate(dict(value))
        except (TypeError, ValueError):
            return None
    return None
