"""Tests of proposal targets and line splitting."""

from __future__ import annotations

import pytest

from resume_agent.domain.cv import Cv
from resume_agent.domain.targets import (
    ParsedTarget,
    TargetValue,
    parse_target,
    read_target,
    split_lines,
    target_label,
)


def test_parse_target_accepts_the_five_allowed_targets() -> None:
    assert parse_target("title") == ParsedTarget(kind="title")
    assert parse_target("summary") == ParsedTarget(kind="summary")
    assert parse_target("experience:id") == ParsedTarget(kind="experience", id="id")
    assert parse_target("skills:id") == ParsedTarget(kind="skills", id="id")
    assert parse_target("project:id") == ParsedTarget(kind="project", id="id")


@pytest.mark.parametrize(
    "target",
    [
        "email",
        "phone",
        "city",
        "links:id",
        "start",
        "end",
        "experience:",
        "skills:",
        "project:",
        "unknown",
    ],
)
def test_parse_target_rejects_everything_else(target: str) -> None:
    assert parse_target(target) is None


def test_split_lines_keeps_content_and_removes_bullets() -> None:
    text = "  -  React  \n\n• TypeScript\n* Python\n*NoSpace\n- - Nested\n- \n"
    assert split_lines(text) == ["React", "TypeScript", "Python", "*NoSpace", "- Nested"]


def test_split_lines_handles_crlf_and_partial_markers() -> None:
    assert split_lines("React\r\nPython\rSQL") == ["React", "Python", "SQL"]
    assert split_lines("") == []
    assert split_lines("- \n• \n* ") == []


def test_read_target_returns_value_kind_and_label(cv_full: Cv) -> None:
    assert read_target(cv_full, "title") == TargetValue(
        value="Développeuse full-stack", kind="text", label="Titre"
    )
    assert read_target(cv_full, "summary") == TargetValue(
        value=cv_full.summary, kind="text", label="Résumé"
    )

    experience = read_target(cv_full, f"experience:{cv_full.experiences[0].id}")
    assert experience is not None
    assert experience.value == cv_full.experiences[0].description
    assert experience.kind == "list"
    assert experience.label == "Expérience : Développeuse full-stack — Lumen Santé"

    skills = read_target(cv_full, f"skills:{cv_full.skill_categories[0].id}")
    assert skills is not None
    assert skills.kind == "list"
    assert skills.label == "Compétences : Langages"

    project = read_target(cv_full, f"project:{cv_full.projects[0].id}")
    assert project is not None
    assert project.kind == "text"
    assert project.label == "Projet : Atelier CV"


def test_read_target_uses_numbered_fallbacks(cv_full: Cv) -> None:
    cv_full.experiences[0].position = ""
    cv_full.experiences[0].company = ""
    cv_full.skill_categories[0].name = ""
    cv_full.projects[0].name = ""

    assert read_target(cv_full, f"experience:{cv_full.experiences[0].id}") == TargetValue(
        value=cv_full.experiences[0].description, kind="list", label="Expérience n° 1"
    )
    assert read_target(cv_full, f"skills:{cv_full.skill_categories[0].id}") == TargetValue(
        value=cv_full.skill_categories[0].skills,
        kind="list",
        label="Compétences : catégorie n° 1",
    )
    assert read_target(cv_full, f"project:{cv_full.projects[0].id}") == TargetValue(
        value=cv_full.projects[0].description, kind="text", label="Projet n° 1"
    )


def test_read_target_keeps_the_available_part_of_the_label(cv_full: Cv) -> None:
    cv_full.experiences[0].company = ""
    current = read_target(cv_full, f"experience:{cv_full.experiences[0].id}")
    assert current is not None
    assert current.label == "Expérience : Développeuse full-stack"


@pytest.mark.parametrize(
    "target",
    [
        "email",
        "phone",
        "city",
        "start",
        "end",
        "experience:missing",
        "skills:missing",
        "project:missing",
        "unknown",
    ],
)
def test_read_target_returns_none_for_invalid_or_unknown_targets(cv_full: Cv, target: str) -> None:
    assert read_target(cv_full, target) is None


def test_links_are_never_targets(cv_full: Cv) -> None:
    assert read_target(cv_full, f"links:{cv_full.personal.links[0].id}") is None


def test_target_label_returns_the_card_label_or_none(cv_full: Cv) -> None:
    assert target_label(cv_full, "title") == "Titre"
    assert target_label(cv_full, "email") is None
    assert target_label(cv_full, "experience:missing") is None


def test_read_target_on_an_empty_cv(cv_empty: Cv) -> None:
    assert read_target(cv_empty, "title") == TargetValue(value="", kind="text", label="Titre")
    assert read_target(cv_empty, "summary") == TargetValue(value="", kind="text", label="Résumé")
