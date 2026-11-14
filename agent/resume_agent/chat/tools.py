"""Read-only chat tools: they render cards and never update the agent state (FR25)."""

from __future__ import annotations

from typing import Final

from langchain.tools import ToolRuntime, tool
from langchain_core.tools import BaseTool

from resume_agent.chat.cards import (
    EMPTY_CV_TEXT,
    INVALID_TARGET_TEXT,
    NO_OFFER_TEXT,
    build_match_card,
    build_proposal_card,
)
from resume_agent.chat.state import AgentState, is_cv_empty, parse_cv, parse_offer


@tool
def show_cv_offer_match(runtime: ToolRuntime[None, AgentState]) -> str:
    """Affiche la carte de correspondance CV / offre. Aucun paramètre."""
    offer = parse_offer(runtime.state.get("offer"))
    if offer is None:
        return NO_OFFER_TEXT
    return build_match_card(parse_cv(runtime.state.get("cv")), offer)


@tool
def propose_cv_change(
    target: str,
    new_text: str,
    runtime: ToolRuntime[None, AgentState],
) -> str:
    """Propose de remplacer UNE cible du CV.

    target : title | summary | experience:<id> | skills:<id> | project:<id>.
    new_text : nouveau contenu complet (listes : un élément par ligne).
    """
    cv = parse_cv(runtime.state.get("cv"))
    if is_cv_empty(cv):
        return EMPTY_CV_TEXT
    card = build_proposal_card(cv, target, new_text)
    if card is None:
        return INVALID_TARGET_TEXT
    return card


CHAT_TOOLS: Final[tuple[BaseTool, ...]] = (show_cv_offer_match, propose_cv_change)
