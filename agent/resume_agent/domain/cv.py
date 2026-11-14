"""Pydantic mirror of the shared CV contract (T-DOMAIN ⇄ P-DOMAIN)."""

from __future__ import annotations

from collections.abc import Mapping
from types import MappingProxyType
from typing import Final, Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

Month = Literal[
    "",
    "01",
    "02",
    "03",
    "04",
    "05",
    "06",
    "07",
    "08",
    "09",
    "10",
    "11",
    "12",
]

MONTHS: Final[tuple[Month, ...]] = (
    "",
    "01",
    "02",
    "03",
    "04",
    "05",
    "06",
    "07",
    "08",
    "09",
    "10",
    "11",
    "12",
)

LanguageLevel = Literal["", "A1", "A2", "B1", "B2", "C1", "C2", "native"]

LANGUAGE_LEVELS: Final[tuple[LanguageLevel, ...]] = (
    "",
    "A1",
    "A2",
    "B1",
    "B2",
    "C1",
    "C2",
    "native",
)

LANGUAGE_LEVEL_LABELS: Final[Mapping[LanguageLevel, str]] = MappingProxyType(
    {
        "": "",
        "A1": "A1",
        "A2": "A2",
        "B1": "B1",
        "B2": "B2",
        "C1": "C1",
        "C2": "C2",
        "native": "Langue maternelle",
    }
)


class CamelModel(BaseModel):
    """Base model: camelCase aliases on the wire, snake_case in Python."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        extra="ignore",
    )


class MonthYear(CamelModel):
    month: Month
    year: str = Field(pattern=r"^(\d{4})?$")


class Link(CamelModel):
    id: str
    label: str
    url: str


class Personal(CamelModel):
    full_name: str
    title: str
    email: str
    phone: str
    city: str
    links: list[Link]


class Experience(CamelModel):
    id: str
    position: str
    company: str
    location: str
    start: MonthYear
    end: MonthYear
    current: bool
    description: str


class Education(CamelModel):
    id: str
    degree: str
    school: str
    start: MonthYear
    end: MonthYear
    honors: str


class SkillCategory(CamelModel):
    id: str
    name: str
    skills: str


class Language(CamelModel):
    id: str
    language: str
    level: LanguageLevel


class Project(CamelModel):
    id: str
    name: str
    url: str
    description: str


class Cv(CamelModel):
    personal: Personal
    summary: str
    experiences: list[Experience]
    educations: list[Education]
    skill_categories: list[SkillCategory]
    languages: list[Language]
    projects: list[Project]
