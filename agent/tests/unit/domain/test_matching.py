"""Tests of FR21 matching."""

from __future__ import annotations

from resume_agent.domain.cv import Cv
from resume_agent.domain.matching import CoverageItem, compute_coverage, cv_search_text, normalize
from resume_agent.domain.offer import KeyPoints


def test_normalize_ignores_case_accents_and_whitespace() -> None:
    assert normalize("  Développeuse   FULL-STACK ") == "developpeuse full-stack"
    assert normalize("Norme FHIR") == "norme fhir"
    assert normalize("Straße") == "strasse"


def test_cv_search_text_contains_the_documented_parts(cv_full: Cv) -> None:
    text = cv_search_text(cv_full)
    assert "Développeuse full-stack" in text
    assert "React" in text
    assert "Langages" in text
    assert "téléconsultation" in text
    assert "rédaction de CV" in text
    assert cv_full.personal.full_name not in text


def test_compute_coverage_matches_the_expected_lists(cv_full: Cv, key_points: KeyPoints) -> None:
    coverage = compute_coverage(cv_full, key_points)

    assert coverage.required == [
        CoverageItem(label="React", status="covered"),
        CoverageItem(label="TypeScript", status="covered"),
        CoverageItem(label="Python", status="covered"),
        CoverageItem(label="PostgreSQL", status="missing"),
        CoverageItem(label="Kubernetes", status="missing"),
    ]
    assert coverage.preferred == [
        CoverageItem(label="Docker", status="covered"),
        CoverageItem(label="Norme FHIR", status="missing"),
        CoverageItem(label="Expérience dans le secteur de la santé", status="missing"),
    ]
    assert coverage.covered_count == 3
    assert coverage.required_count == 5


def test_compute_coverage_marks_everything_missing_on_an_empty_cv(
    cv_empty: Cv, key_points: KeyPoints
) -> None:
    coverage = compute_coverage(cv_empty, key_points)
    assert coverage.covered_count == 0
    assert all(item.status == "missing" for item in coverage.required)
    assert all(item.status == "missing" for item in coverage.preferred)


def test_compute_coverage_ignores_accents_and_case(cv_full: Cv, key_points: KeyPoints) -> None:
    cv_full.summary = "Expérience dans le SECTEUR DE LA SANTE"
    coverage = compute_coverage(cv_full, key_points)
    assert coverage.preferred[2].status == "covered"


def test_compute_coverage_ignores_blank_labels(cv_full: Cv, key_points: KeyPoints) -> None:
    key_points.required_skills = ["  "]
    key_points.preferred_skills = []
    coverage = compute_coverage(cv_full, key_points)
    assert coverage.required == [CoverageItem(label="  ", status="missing")]
    assert coverage.preferred == []
    assert coverage.required_count == 1
    assert coverage.covered_count == 0
