"""CV emptiness rules (FR10), mirror of the client ``isCvEmpty``."""

from __future__ import annotations

from resume_agent.domain.cv import Cv, Education, Experience, Project, SkillCategory
from resume_agent.domain.targets import split_lines


def _is_blank(text: str) -> bool:
    return not text.strip()


def _is_date_absent(month: str, year: str) -> bool:
    return month == "" or year == ""


def _has_no_lines(text: str) -> bool:
    return not split_lines(text)


def _experience_blank(experience: Experience) -> bool:
    return (
        _is_blank(experience.position)
        and _is_blank(experience.company)
        and _is_blank(experience.location)
        and _is_date_absent(experience.start.month, experience.start.year)
        and _is_date_absent(experience.end.month, experience.end.year)
        and _has_no_lines(experience.description)
    )


def _education_blank(education: Education) -> bool:
    return (
        _is_blank(education.degree)
        and _is_blank(education.school)
        and _is_date_absent(education.start.month, education.start.year)
        and _is_date_absent(education.end.month, education.end.year)
        and _is_blank(education.honors)
    )


def _skill_category_blank(category: SkillCategory) -> bool:
    return _is_blank(category.name) and _has_no_lines(category.skills)


def _project_blank(project: Project) -> bool:
    return _is_blank(project.name) and _is_blank(project.url) and _is_blank(project.description)


def is_cv_empty(cv: Cv) -> bool:
    """True when the CV has no content at all (FR10, architecture §5)."""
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
