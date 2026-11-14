"""Coverage of the offer skills by the real CV (FR21)."""

from __future__ import annotations

import unicodedata
from dataclasses import dataclass
from typing import Literal

from resume_agent.domain.cv import Cv
from resume_agent.domain.offer import KeyPoints
from resume_agent.domain.targets import split_lines

CoverageStatus = Literal["covered", "missing"]


@dataclass(frozen=True)
class CoverageItem:
    label: str
    status: CoverageStatus


@dataclass(frozen=True)
class CoverageResult:
    required: list[CoverageItem]
    preferred: list[CoverageItem]
    covered_count: int
    required_count: int


def normalize(text: str) -> str:
    """NFKD, diacritics removed, casefolded and whitespace-compressed."""
    decomposed = unicodedata.normalize("NFKD", text)
    without_diacritics = "".join(
        character for character in decomposed if not unicodedata.combining(character)
    )
    return " ".join(without_diacritics.casefold().split())


def cv_search_text(cv: Cv) -> str:
    """Title, summary, category names/skills, experience and project descriptions."""
    parts: list[str] = [cv.personal.title, cv.summary]

    for category in cv.skill_categories:
        parts.append(category.name)
        parts.extend(split_lines(category.skills))
    for experience in cv.experiences:
        parts.append(experience.description)
    for project in cv.projects:
        parts.append(project.description)

    return "\n".join(parts)


def _status_of(label: str, normalized_cv_text: str) -> CoverageStatus:
    needle = normalize(label)
    if needle and needle in normalized_cv_text:
        return "covered"
    return "missing"


def compute_coverage(cv: Cv, key_points: KeyPoints) -> CoverageResult:
    """Classifies required and preferred skills as covered or missing."""
    cv_text = normalize(cv_search_text(cv))
    required = [
        CoverageItem(label=label, status=_status_of(label, cv_text))
        for label in key_points.required_skills
    ]
    preferred = [
        CoverageItem(label=label, status=_status_of(label, cv_text))
        for label in key_points.preferred_skills
    ]
    return CoverageResult(
        required=required,
        preferred=preferred,
        covered_count=sum(item.status == "covered" for item in required),
        required_count=len(required),
    )
