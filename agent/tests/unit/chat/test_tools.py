"""Chat tools: imposed texts, read-only surfaces, no state update (FR25, FR27)."""

from __future__ import annotations

import json
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any, cast

from langgraph.types import Command

from resume_agent.chat.cards import (
    EMPTY_CV_TEXT,
    INVALID_TARGET_TEXT,
    NO_OFFER_TEXT,
    build_match_card,
)
from resume_agent.chat.graph import build_graph
from resume_agent.chat.tools import propose_cv_change, show_cv_offer_match
from resume_agent.domain.cv import Cv
from resume_agent.domain.offer import ActiveOffer
from resume_agent.llm.fake import FakeChatModel


@dataclass
class FakeRuntime:
    """Minimal stand-in for `ToolRuntime`: the chat tools only read `state`."""

    state: Mapping[str, Any]


def _data_model(payload: str) -> dict[str, Any]:
    operations = json.loads(payload)["a2ui_operations"]
    value: dict[str, Any] = next(
        operation["updateDataModel"]["value"]
        for operation in operations
        if "updateDataModel" in operation
    )
    return value


def test_without_an_offer_the_match_tool_returns_the_imposed_text(
    cv_full_data: dict[str, Any],
) -> None:
    result = show_cv_offer_match.func(
        runtime=FakeRuntime(state={"cv": cv_full_data, "offer": None})
    )

    assert result == NO_OFFER_TEXT
    assert "a2ui_operations" not in result


def test_with_an_offer_the_match_tool_returns_a_surface_computed_from_the_state(
    cv_full_data: dict[str, Any], offer_demo_data: dict[str, Any]
) -> None:
    result = show_cv_offer_match.func(
        runtime=FakeRuntime(state={"cv": cv_full_data, "offer": offer_demo_data})
    )

    assert isinstance(result, str)
    data = _data_model(result)
    assert data["summary"] == "3 / 5 compétences requises couvertes"
    assert data["coveredCount"] == "3"
    assert data["requiredCount"] == "5"
    assert data["required"][0] == {"label": "React", "status": "covered"}
    assert data["required"][3] == {"label": "PostgreSQL", "status": "missing"}
    assert data["preferred"][0] == {"label": "Docker", "status": "covered"}


def test_an_invalid_state_cv_is_treated_as_an_empty_cv(
    offer_demo_data: dict[str, Any],
) -> None:
    runtime = FakeRuntime(state={"cv": {"not": "a cv"}, "offer": offer_demo_data})

    match = show_cv_offer_match.func(runtime=runtime)
    proposal = propose_cv_change.func(target="summary", new_text="x", runtime=runtime)

    assert _data_model(match)["coveredCount"] == "0"
    assert proposal == EMPTY_CV_TEXT


def test_an_empty_cv_returns_the_imposed_text_without_a_card(
    cv_empty_data: dict[str, Any],
) -> None:
    result = propose_cv_change.func(
        target="summary",
        new_text="Nouveau résumé",
        runtime=FakeRuntime(state={"cv": cv_empty_data, "offer": None}),
    )

    assert result == EMPTY_CV_TEXT
    assert "a2ui_operations" not in result


def test_an_invalid_target_returns_the_imposed_text_without_a_card(
    cv_full_data: dict[str, Any],
) -> None:
    result = propose_cv_change.func(
        target="email",
        new_text="nouvelle@adresse.fr",
        runtime=FakeRuntime(state={"cv": cv_full_data, "offer": None}),
    )

    assert result == INVALID_TARGET_TEXT
    assert "a2ui_operations" not in result


def test_a_valid_target_returns_a_proposal_whose_before_comes_from_the_cv(
    cv_full_data: dict[str, Any],
) -> None:
    new_text = "Nouveau résumé proposé par le modèle"
    result = propose_cv_change.func(
        target="summary",
        new_text=new_text,
        runtime=FakeRuntime(state={"cv": cv_full_data, "offer": None}),
    )

    assert isinstance(result, str)
    data = _data_model(result)
    assert data["before"] == cv_full_data["summary"]
    assert data["targetLabel"] == "Résumé"
    assert data["after"] == new_text


def test_the_registered_tools_never_return_a_state_update(
    cv_full_data: dict[str, Any], offer_demo_data: dict[str, Any]
) -> None:
    graph = build_graph(FakeChatModel())
    tools_by_name = cast(Any, graph.nodes["tools"]).bound.tools_by_name

    assert set(tools_by_name) == {"show_cv_offer_match", "propose_cv_change"}

    runtime = FakeRuntime(state={"cv": cv_full_data, "offer": offer_demo_data})
    results = [
        tools_by_name["show_cv_offer_match"].func(runtime=runtime),
        tools_by_name["propose_cv_change"].func(target="summary", new_text="x", runtime=runtime),
    ]

    for result in results:
        assert not isinstance(result, Command)
        # A plain tool message must not carry a state update either.
        assert not (isinstance(result, dict) and ("cv" in result or "offer" in result))


def test_match_card_uses_the_expected_surface_prefix(
    cv_full_data: dict[str, Any], offer_demo_data: dict[str, Any]
) -> None:
    payload = build_match_card(
        Cv.model_validate(cv_full_data), ActiveOffer.model_validate(offer_demo_data)
    )
    surface = json.loads(payload)["a2ui_operations"][0]["createSurface"]
    assert surface["surfaceId"].startswith("match-")
