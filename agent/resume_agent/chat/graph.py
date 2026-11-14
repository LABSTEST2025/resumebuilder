"""LangGraph chat agent with a dynamic prompt built from the AG-UI state (FR20, §7.6)."""

from __future__ import annotations

from collections.abc import Mapping
from typing import Any, Final

from langchain.agents import AgentState as BaseAgentState
from langchain.agents import create_agent
from langchain.agents.middleware import ModelRequest, dynamic_prompt
from langchain_core.language_models import BaseChatModel
from langgraph.graph.state import CompiledStateGraph

from resume_agent.chat.state import AgentState, parse_cv, parse_offer
from resume_agent.chat.tools import CHAT_TOOLS
from resume_agent.llm.prompts import build_chat_system_prompt

# The model must repeat imposed tool sentences verbatim (UX §6.4, architecture §4.7).
CHAT_INSTRUCTIONS: Final[str] = (
    "Lorsqu'un outil renvoie une phrase au lieu d'une carte, reprends-la telle quelle sans la "
    "reformuler. Ne répète pas le contenu d'une carte affichée."
)


def system_prompt_for_state(state: Mapping[str, object]) -> str:
    """The per-run system prompt: CV JSON block plus the delimited active offer."""
    cv = parse_cv(state.get("cv"))
    offer = parse_offer(state.get("offer"))
    return "\n\n".join([build_chat_system_prompt(cv, offer), CHAT_INSTRUCTIONS])


@dynamic_prompt
def _chat_prompt(request: ModelRequest[None]) -> str:
    return system_prompt_for_state(request.state)


def build_graph(
    model: BaseChatModel,
) -> CompiledStateGraph[BaseAgentState[Any], None, Any, Any]:
    """Build the chat graph: two read-only tools and the state-derived prompt."""
    return create_agent(
        model=model,
        tools=list(CHAT_TOOLS),
        middleware=[_chat_prompt],
        state_schema=AgentState,
    )
