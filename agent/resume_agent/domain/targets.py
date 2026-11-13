"""Proposal targets and line splitting (FR22, architecture §4.2)."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Literal

from resume_agent.domain.cv import Cv

TargetKind = Literal["text", "list"]
TargetName = Literal["title", "summary", "experience", "skills", "project"]

_BULLET_MARKERS = frozenset({"-", "•", "*"})
_PREFIXES: tuple[tuple[str, TargetName], ...] = (
    ("experience:", "experience"),
    ("skills:", "skills"),
    ("project:", "project"),
)
_LINE_BREAK = re.compile(r"\r\n|\r|\n")


@dataclass(frozen=True)
class ParsedTarget:
    kind: TargetName
    id: str | None = None


@dataclass(frozen=True)
class TargetValue:
    value: str
    kind: TargetKind
    label: str


def parse_target(target: str) -> ParsedTarget | None:
    """Parses a proposal target; contact fields, links and dates are invalid."""
    if target == "title":
        return ParsedTarget(kind="title")
    if target == "summary":
        return ParsedTarget(kind="summary")

    for prefix, kind in _PREFIXES:
        if target.startswith(prefix):
            identifier = target[len(prefix) :]
            if not identifier:
                return None
            return ParsedTarget(kind=kind, id=identifier)

    return None


def split_lines(text: str) -> list[str]:
    """Splits a textarea value into rendered lines (bullets or skills)."""
    lines: list[str] = []

    for raw_line in _LINE_BREAK.split(text):
        line = raw_line.strip()
        if not line:
            continue

        marker = line[0]
        is_bullet_marker = marker in _BULLET_MARKERS
        marker_is_followed_by_space = len(line) == 1 or line[1].isspace()
        content = line[1:].strip() if is_bullet_marker and marker_is_followed_by_space else line

        if content:
            lines.append(content)

    return lines


def _experience_label(position: str, company: str, rank: int) -> str:
    parts = [part.strip() for part in (position, company) if part.strip()]
    if not parts:
        return f"Expérience n° {rank}"
    return f"Expérience : {' — '.join(parts)}"


def _skill_category_label(name: str, rank: int) -> str:
    clean_name = name.strip()
    if not clean_name:
        return f"Compétences : catégorie n° {rank}"
    return f"Compétences : {clean_name}"


def _project_label(name: str, rank: int) -> str:
    clean_name = name.strip()
    if not clean_name:
        return f"Projet n° {rank}"
    return f"Projet : {clean_name}"


def read_target(cv: Cv, target: str) -> TargetValue | None:
    """Reads the current value, kind and French label of a target."""
    parsed = parse_target(target)
    if parsed is None:
        return None

    if parsed.kind == "title":
        return TargetValue(value=cv.personal.title, kind="text", label="Titre")
    if parsed.kind == "summary":
        return TargetValue(value=cv.summary, kind="text", label="Résumé")

    if parsed.kind == "experience":
        for rank, experience in enumerate(cv.experiences, start=1):
            if experience.id == parsed.id:
                return TargetValue(
                    value=experience.description,
                    kind="list",
                    label=_experience_label(experience.position, experience.company, rank),
                )
        return None

    if parsed.kind == "skills":
        for rank, category in enumerate(cv.skill_categories, start=1):
            if category.id == parsed.id:
                return TargetValue(
                    value=category.skills,
                    kind="list",
                    label=_skill_category_label(category.name, rank),
                )
        return None

    for rank, project in enumerate(cv.projects, start=1):
        if project.id == parsed.id:
            return TargetValue(
                value=project.description,
                kind="text",
                label=_project_label(project.name, rank),
            )
    return None


def target_label(cv: Cv, target: str) -> str | None:
    """Label shown on a proposal card, or None for an invalid target."""
    current = read_target(cv, target)
    return current.label if current is not None else None
