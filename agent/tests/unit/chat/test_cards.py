"""Fixed-schema cards: data computed from the CV, never from the model (FR21, FR22, FR27)."""

from __future__ import annotations

import json
import uuid
from typing import Any

from resume_agent.chat.cards import (
    CATALOG_ID,
    MATCH_FOOTER,
    MATCH_HEADING,
    MATCH_SCHEMA,
    NO_REQUIRED_SKILLS_SUMMARY,
    PREFERRED_EMPTY_TEXT,
    PREFERRED_HEADING,
    PROPOSAL_SCHEMA,
    REQUIRED_EMPTY_TEXT,
    REQUIRED_HEADING,
    build_match_card,
    build_match_data_model,
    build_proposal_card,
    build_proposal_data_model,
)
from resume_agent.domain.cv import Cv
from resume_agent.domain.offer import ActiveOffer


def _operations(payload: str) -> list[dict[str, Any]]:
    decoded = json.loads(payload)
    operations: list[dict[str, Any]] = decoded["a2ui_operations"]
    return operations


def _create_surface(operations: list[dict[str, Any]]) -> dict[str, Any]:
    return next(
        operation["createSurface"] for operation in operations if "createSurface" in operation
    )


def _update_components(operations: list[dict[str, Any]]) -> dict[str, Any]:
    return next(
        operation["updateComponents"] for operation in operations if "updateComponents" in operation
    )


def _data_model(operations: list[dict[str, Any]]) -> dict[str, Any]:
    value: dict[str, Any] = next(
        operation["updateDataModel"]["value"]
        for operation in operations
        if "updateDataModel" in operation
    )
    return value


def _assert_no_none(value: Any) -> None:
    assert value is not None
    if isinstance(value, dict):
        for child in value.values():
            _assert_no_none(child)
    elif isinstance(value, list):
        for child in value:
            _assert_no_none(child)


def _component_names(schema: list[dict[str, Any]]) -> set[str]:
    return {str(component["component"]) for component in schema}


def _component_ids(schema: list[dict[str, Any]]) -> list[str]:
    return [str(component["id"]) for component in schema]


def test_catalog_id_matches_the_shared_expectations(expectations_data: dict[str, Any]) -> None:
    assert expectations_data["catalogId"] == CATALOG_ID


def test_match_schema_is_a_fixed_tree_with_existing_child_references() -> None:
    ids = _component_ids(MATCH_SCHEMA)
    assert len(ids) == len(set(ids))
    assert _component_names(MATCH_SCHEMA) == {"MatchCard", "CoverageList", "CoverageRow"}

    root = MATCH_SCHEMA[0]
    assert root["id"] == "root"
    assert root["requiredList"] in ids
    assert root["preferredList"] in ids
    for component in MATCH_SCHEMA:
        items = component.get("items")
        if isinstance(items, dict):
            assert items["componentId"] in ids


def test_proposal_schema_is_the_fixed_proposal_tree() -> None:
    assert _component_ids(PROPOSAL_SCHEMA) == ["root"]
    assert _component_names(PROPOSAL_SCHEMA) == {"ProposalCard"}
    assert PROPOSAL_SCHEMA[0]["component"] == "ProposalCard"


def test_match_card_surface_is_computed_from_the_real_cv(
    cv_full: Cv,
    offer_demo: ActiveOffer,
    expectations_data: dict[str, Any],
) -> None:
    operations = _operations(build_match_card(cv_full, offer_demo))
    surface = _create_surface(operations)
    data = _data_model(operations)

    assert surface["catalogId"] == CATALOG_ID
    assert str(surface["surfaceId"]).startswith("match-")
    assert _update_components(operations)["components"] == MATCH_SCHEMA

    assert data["heading"] == MATCH_HEADING
    assert data["subtitle"] == "Développeur·se full-stack React / Python, Lumen Santé"
    assert data["summary"] == "3 / 5 compétences requises couvertes"
    assert data["coveredCount"] == "3"
    assert data["requiredCount"] == "5"
    assert data["footer"] == MATCH_FOOTER
    assert data["required"] == expectations_data["coverage"][0]["required"]
    assert data["preferred"] == expectations_data["coverage"][0]["preferred"]
    _assert_no_none(data)


def test_match_card_omits_the_subtitle_when_the_offer_has_no_title_or_company(
    cv_full: Cv, offer_demo: ActiveOffer
) -> None:
    key_points = offer_demo.key_points.model_copy(update={"job_title": None, "company": None})
    offer = offer_demo.model_copy(update={"key_points": key_points})

    data = build_match_data_model(cv_full, offer)

    assert "subtitle" not in data
    _assert_no_none(data)


def test_match_card_without_required_skills_uses_the_imposed_summary(
    cv_full: Cv, offer_demo: ActiveOffer
) -> None:
    key_points = offer_demo.key_points.model_copy(update={"required_skills": []})
    offer = offer_demo.model_copy(update={"key_points": key_points})

    data = build_match_data_model(cv_full, offer)

    assert data["summary"] == NO_REQUIRED_SKILLS_SUMMARY
    assert data["coveredCount"] == "0"
    assert data["requiredCount"] == "0"
    assert data["required"] == []
    assert MATCH_SCHEMA[0]["heading"] == {"path": "/heading"}
    assert MATCH_SCHEMA[0]["footer"] == {"path": "/footer"}
    literal_headings = {
        component["heading"]
        for component in MATCH_SCHEMA
        if isinstance(component.get("heading"), str)
    }
    assert REQUIRED_HEADING in literal_headings
    assert PREFERRED_HEADING in literal_headings
    assert REQUIRED_EMPTY_TEXT in {component.get("emptyText") for component in MATCH_SCHEMA}
    assert PREFERRED_EMPTY_TEXT in {component.get("emptyText") for component in MATCH_SCHEMA}


def test_proposal_surface_reads_before_and_target_label_from_the_cv(
    cv_full: Cv,
) -> None:
    payload = build_proposal_card(cv_full, "summary", "Après proposé par le modèle")
    assert payload is not None
    operations = _operations(payload)
    surface = _create_surface(operations)
    data = _data_model(operations)

    assert surface["catalogId"] == CATALOG_ID
    surface_id = str(surface["surfaceId"])
    assert surface_id.startswith("proposal-")
    uuid.UUID(surface_id.removeprefix("proposal-"))
    uuid.UUID(data["proposalId"])
    assert data["proposalId"] != surface_id.removeprefix("proposal-")

    assert data["target"] == "summary"
    assert data["targetLabel"] == "Résumé"
    assert data["kind"] == "text"
    assert data["before"] == cv_full.summary
    assert data["after"] == "Après proposé par le modèle"
    assert data["beforeLines"] == [cv_full.summary]
    assert data["afterLines"] == ["Après proposé par le modèle"]
    _assert_no_none(data)


def test_proposal_surface_on_a_list_target_keeps_the_cv_lines(cv_full: Cv) -> None:
    experience_id = cv_full.experiences[0].id
    data = build_proposal_data_model(
        cv_full,
        f"experience:{experience_id}",
        "Première puce\nDeuxième puce",
        proposal_id="proposal-id",
    )

    assert data is not None
    assert data["kind"] == "list"
    assert data["targetLabel"] == "Expérience : Développeuse full-stack — Lumen Santé"
    assert data["before"] == cv_full.experiences[0].description
    assert data["beforeLines"] == cv_full.experiences[0].description.splitlines()
    assert data["afterLines"] == ["Première puce", "Deuxième puce"]


def test_each_proposal_gets_a_fresh_id_and_surface(cv_full: Cv) -> None:
    first = build_proposal_card(cv_full, "title", "Nouveau titre")
    second = build_proposal_card(cv_full, "title", "Nouveau titre")
    assert first is not None and second is not None

    first_data = _data_model(_operations(first))
    second_data = _data_model(_operations(second))
    first_surface = _create_surface(_operations(first))
    second_surface = _create_surface(_operations(second))

    assert first_data["proposalId"] != second_data["proposalId"]
    assert first_surface["surfaceId"] != second_surface["surfaceId"]


def test_an_invalid_target_yields_no_surface(cv_full: Cv) -> None:
    assert build_proposal_card(cv_full, "email", "x") is None
    assert build_proposal_data_model(cv_full, "phone", "x", proposal_id="id") is None
