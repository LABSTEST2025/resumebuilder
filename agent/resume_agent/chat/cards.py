"""Fixed-schema A2UI cards computed from the real state (FR21, FR22, FR27)."""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Any, Final
from uuid import uuid4

from copilotkit import a2ui

from resume_agent.domain.cv import Cv
from resume_agent.domain.matching import CoverageResult, compute_coverage
from resume_agent.domain.offer import ActiveOffer, KeyPoints
from resume_agent.domain.targets import read_target, split_lines

# Must match `src/a2ui/catalog-id.ts` and `contracts/fixtures/expectations.json`.
CATALOG_ID: Final[str] = "copilotkit://atelier-cv-catalog"

# Imposed assistant sentences (UX §6.4, architecture §4.7): the model repeats them verbatim.
NO_OFFER_TEXT: Final[str] = (
    "Aucune offre active. Analysez une offre dans l'onglet Offre, puis redemandez la comparaison."
)
INVALID_TARGET_TEXT: Final[str] = (
    "Je ne peux pas proposer de modification pour cette partie du CV. Je peux modifier le titre, "
    "le résumé, les puces d'une expérience, les compétences d'une catégorie ou la description d'un "
    "projet."
)
EMPTY_CV_TEXT: Final[str] = (
    "Votre CV est vide. Complétez au moins une section dans l'onglet CV pour que je propose des "
    "reformulations."
)

# Card texts (UX §4.3.3 and §4.3.4), centralized here for the Python side (architecture §9).
MATCH_HEADING: Final[str] = "Correspondance avec l'offre"
MATCH_FOOTER: Final[str] = (
    "Couverte : le terme apparaît dans votre CV. Calculée sur votre CV au moment de la demande."
)
REQUIRED_HEADING: Final[str] = "Compétences requises"
REQUIRED_EMPTY_TEXT: Final[str] = "Aucune compétence requise identifiée."
PREFERRED_HEADING: Final[str] = "Compétences appréciées"
PREFERRED_EMPTY_TEXT: Final[str] = "Aucune compétence appréciée identifiée."
NO_REQUIRED_SKILLS_SUMMARY: Final[str] = "L'offre ne liste aucune compétence requise."

_SCHEMAS_DIR: Final[Path] = Path(__file__).parent / "a2ui_schemas"
MATCH_SCHEMA: Final[list[dict[str, Any]]] = a2ui.load_schema(_SCHEMAS_DIR / "match.json")
PROPOSAL_SCHEMA: Final[list[dict[str, Any]]] = a2ui.load_schema(_SCHEMAS_DIR / "proposal.json")


def _new_id() -> str:
    return str(uuid4())


def _render(surface_id: str, schema: list[dict[str, Any]], data: dict[str, Any]) -> str:
    return a2ui.render(
        operations=[
            a2ui.create_surface(surface_id, catalog_id=CATALOG_ID),
            a2ui.update_components(surface_id, schema),
            a2ui.update_data_model(surface_id, data),
        ]
    )


def _subtitle(key_points: KeyPoints) -> str | None:
    parts = [
        part.strip()
        for part in (key_points.job_title, key_points.company)
        if part is not None and part.strip()
    ]
    return ", ".join(parts) if parts else None


def _summary(coverage: CoverageResult) -> str:
    if coverage.required_count == 0:
        return NO_REQUIRED_SKILLS_SUMMARY
    return f"{coverage.covered_count} / {coverage.required_count} compétences requises couvertes"


def build_match_data_model(cv: Cv, offer: ActiveOffer) -> dict[str, Any]:
    """Coverage computed by `matching.py` from the real CV and the offer key points."""
    coverage = compute_coverage(cv, offer.key_points)
    data: dict[str, Any] = {
        "heading": MATCH_HEADING,
        "summary": _summary(coverage),
        "coveredCount": str(coverage.covered_count),
        "requiredCount": str(coverage.required_count),
        "required": [{"label": item.label, "status": item.status} for item in coverage.required],
        "preferred": [{"label": item.label, "status": item.status} for item in coverage.preferred],
        "footer": MATCH_FOOTER,
    }
    subtitle = _subtitle(offer.key_points)
    if subtitle is not None:
        data["subtitle"] = subtitle
    return data


def build_match_card(cv: Cv, offer: ActiveOffer, *, new_id: Callable[[], str] = _new_id) -> str:
    """A fresh match surface; the model never provides any of its data."""
    return _render(
        f"match-{new_id()}",
        MATCH_SCHEMA,
        build_match_data_model(cv, offer),
    )


def build_proposal_data_model(
    cv: Cv,
    target: str,
    new_text: str,
    proposal_id: str,
) -> dict[str, Any] | None:
    """Proposal data read from the CV, with `after` being the only model-provided text."""
    current = read_target(cv, target)
    if current is None:
        return None
    return {
        "proposalId": proposal_id,
        "target": target,
        "targetLabel": current.label,
        "kind": current.kind,
        "before": current.value,
        "after": new_text,
        "beforeLines": split_lines(current.value),
        "afterLines": split_lines(new_text),
    }


def build_proposal_card(
    cv: Cv,
    target: str,
    new_text: str,
    *,
    new_id: Callable[[], str] = _new_id,
) -> str | None:
    """A fresh proposal surface, or None for a target outside the FR22 whitelist."""
    data = build_proposal_data_model(cv, target, new_text, proposal_id=new_id())
    if data is None:
        return None
    return _render(f"proposal-{new_id()}", PROPOSAL_SCHEMA, data)
