"""Chat agent state and safe reads from the AG-UI state copy (FR20, FR25)."""

from __future__ import annotations

from collections.abc import Mapping
from types import MappingProxyType
from typing import Any, Final

from langchain.agents import AgentState as BaseAgentState

from resume_agent.domain.cv import Cv, Education, Experience, MonthYear, Project, SkillCategory
from resume_agent.domain.offer import ActiveOffer
from resume_agent.domain.targets import split_lines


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


def _is_blank(text: str) -> bool:
    return not text.strip()


def _date_absent(date: MonthYear) -> bool:
    return date.month == "" or date.year == ""


def _experience_blank(experience: Experience) -> bool:
    return (
        _is_blank(experience.position)
        and _is_blank(experience.company)
        and _is_blank(experience.location)
        and _date_absent(experience.start)
        and _date_absent(experience.end)
        and not split_lines(experience.description)
    )


def _education_blank(education: Education) -> bool:
    return (
        _is_blank(education.degree)
        and _is_blank(education.school)
        and _date_absent(education.start)
        and _date_absent(education.end)
        and _is_blank(education.honors)
    )


def _skill_category_blank(category: SkillCategory) -> bool:
    return _is_blank(category.name) and not split_lines(category.skills)


def _project_blank(project: Project) -> bool:
    return _is_blank(project.name) and _is_blank(project.url) and _is_blank(project.description)


def is_cv_empty(cv: Cv) -> bool:
    """True when the CV has no content at all (mirror of the client `isCvEmpty`)."""
    personal = cv.personal
    personal_is_blank = all(
        _is_blank(value)
        for value in (
            personal.full_name,
            personal.title,
            personal.email,
            personal.phone,
            personal.city,
        )
    )
    links_are_blank = all(_is_blank(link.label) and _is_blank(link.url) for link in personal.links)

    return (
        personal_is_blank
        and links_are_blank
        and _is_blank(cv.summary)
        and all(_experience_blank(experience) for experience in cv.experiences)
        and all(_education_blank(education) for education in cv.educations)
        and all(_skill_category_blank(category) for category in cv.skill_categories)
        and all(_is_blank(language.language) and language.level == "" for language in cv.languages)
        and all(_project_blank(project) for project in cv.projects)
    )
