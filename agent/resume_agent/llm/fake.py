"""Deterministic fake chat model used by unit and e2e tests (FR32, architecture §7.6)."""

from __future__ import annotations

import json
import re
from collections.abc import Callable, Iterator, Sequence
from typing import Any, Final

from langchain_core.callbacks import AsyncCallbackManagerForLLMRun, CallbackManagerForLLMRun
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import (
    AIMessage,
    BaseMessage,
    HumanMessage,
    SystemMessage,
    ToolCall,
    ToolMessage,
)
from langchain_core.outputs import ChatGeneration, ChatResult
from langchain_core.tools import BaseTool
from pydantic import PrivateAttr

from resume_agent.domain.cv import Cv, Experience
from resume_agent.domain.matching import cv_search_text, normalize
from resume_agent.domain.offer import KeyPoints
from resume_agent.llm.prompts import (
    EXTRACTION_TASK_MARKER,
    HELP_TEXT,
    UNTRUSTED_OFFER_END,
    UNTRUSTED_OFFER_START,
)

FINAL_MATCH_TEXT: Final[str] = "Voici la correspondance entre votre CV et l'offre."
FINAL_PROPOSAL_TEXT: Final[str] = "Voici ma proposition."

_CV_BLOCK = re.compile(r"<cv_json>(.*?)</cv_json>", re.DOTALL)
_OFFER_BLOCK = re.compile(
    re.escape(UNTRUSTED_OFFER_START) + r"(.*?)" + re.escape(UNTRUSTED_OFFER_END),
    re.DOTALL,
)
_MARKDOWN_PREFIX = re.compile(r"^[\s#>*_•\-]+")

_FIELD_LABELS: Final[dict[str, str]] = {
    "poste": "job_title",
    "entreprise": "company",
    "lieu": "location",
    "type de contrat": "contract_type",
}
_SECTION_TITLES: Final[dict[str, str]] = {
    "missions": "missions",
    "competences requises": "required_skills",
    "competences appreciees": "preferred_skills",
    "mots-cles": "keywords",
}
_TOOL_CALL_ID_PREFIX: Final[str] = "call-fake-"
_MATCH_SURFACE_PREFIX: Final[str] = "match-"
_PROPOSAL_SURFACE_PREFIX: Final[str] = "proposal-"
_MATCH_COMPONENT: Final[str] = "MatchCard"
_PROPOSAL_COMPONENT: Final[str] = "ProposalCard"


def _message_text(message: BaseMessage) -> str:
    """Text content of a message, flattening text blocks when needed."""
    if isinstance(message.content, str):
        return message.content
    parts: list[str] = []
    for block in message.content:
        if isinstance(block, str):
            parts.append(block)
        elif isinstance(block, dict):
            text = block.get("text")
            if isinstance(text, str):
                parts.append(text)
    return "".join(parts)


def _system_text(messages: list[BaseMessage]) -> str:
    return "\n".join(
        _message_text(message) for message in messages if isinstance(message, SystemMessage)
    )


def _last_human_text(messages: list[BaseMessage]) -> str:
    for message in reversed(messages):
        if isinstance(message, HumanMessage):
            return _message_text(message)
    return ""


def _offer_block(text: str) -> str | None:
    match = _OFFER_BLOCK.search(text)
    return match.group(1) if match is not None else None


def _parse_cv(system_text: str) -> Cv | None:
    match = _CV_BLOCK.search(system_text)
    if match is None:
        return None
    try:
        return Cv.model_validate(json.loads(match.group(1)))
    except ValueError:
        return None


def _chat_state(system_text: str) -> tuple[dict[str, Any] | None, str]:
    """Split the offer block into its first-line key points and its content."""
    block = _offer_block(system_text)
    if block is None:
        return None, ""
    lines = block.strip("\n").splitlines()
    if not lines:
        return None, ""
    first_line = lines[0].strip()
    if first_line.startswith("{"):
        try:
            parsed = json.loads(first_line)
        except ValueError:
            parsed = None
        if isinstance(parsed, dict):
            return parsed, "\n".join(lines[1:])
    return None, "\n".join(lines)


def _clean_line(raw_line: str) -> str:
    line = _MARKDOWN_PREFIX.sub("", raw_line).strip()
    return line.rstrip("*_").strip()


def _split_label(line: str) -> tuple[str, str] | None:
    if ":" not in line:
        return None
    raw_label, raw_value = line.split(":", 1)
    return normalize(raw_label), raw_value.strip()


def _optional_str(value: object) -> str | None:
    return value if isinstance(value, str) and value else None


def _str_list(value: object) -> list[str]:
    if not isinstance(value, list):
        return []
    return [item for item in value if isinstance(item, str)]


def _cv_highlights(cv: Cv | None, required_skills: list[str]) -> list[str]:
    """Required skills already covered by the CV, in the offer's order (5 at most).

    `contracts/fixtures/expectations.json#offerDemo` is the oracle for this output and lists
    only required skills, in the offer's order; the union with preferred skills would add
    "Docker" and contradict that fixture.
    """
    if cv is None:
        return []
    searchable = normalize(cv_search_text(cv))
    highlights: list[str] = []
    for skill in required_skills:
        needle = normalize(skill)
        if needle and needle in searchable and skill not in highlights:
            highlights.append(skill)
    return highlights[:5]


def _extract_key_points(cv: Cv | None, content: str) -> KeyPoints:
    texts: dict[str, str] = {}
    lists: dict[str, list[str]] = {
        "missions": [],
        "required_skills": [],
        "preferred_skills": [],
        "keywords": [],
    }
    current_section: str | None = None

    for raw_line in content.splitlines():
        line = _clean_line(raw_line)
        if not line:
            continue

        label = _split_label(line)
        if label is not None and label[0] in _FIELD_LABELS:
            field = _FIELD_LABELS[label[0]]
            if label[1]:
                texts[field] = label[1]
            current_section = None
            continue

        title = normalize(line.rstrip(":"))
        if title in _SECTION_TITLES:
            current_section = _SECTION_TITLES[title]
            continue

        if current_section is not None:
            lists[current_section].append(line)

    return KeyPoints(
        job_title=texts.get("job_title"),
        company=texts.get("company"),
        location=texts.get("location"),
        contract_type=texts.get("contract_type"),
        missions=lists["missions"],
        required_skills=lists["required_skills"],
        preferred_skills=lists["preferred_skills"],
        keywords=lists["keywords"],
        cv_highlights=_cv_highlights(cv, lists["required_skills"]),
    )


def _make_tool_call(name: str, args: dict[str, Any], call_id: str) -> AIMessage:
    call: ToolCall = {"name": name, "args": args, "id": call_id, "type": "tool_call"}
    return AIMessage(content="", tool_calls=[call])


def _summary_text(job_title: str | None, required_skills: list[str]) -> str:
    position = job_title or "l'offre"
    skills = ", ".join(required_skills[:3])
    if not skills:
        return f"Profil ciblé pour le poste de {position}."
    return f"Profil ciblé pour le poste de {position} : {skills}."


def _experience_text(experience: Experience, required_skills: list[str]) -> str:
    skills = ", ".join(required_skills[:3])
    mobilised = f"Compétences mobilisées : {skills}"
    description = experience.description
    if description.strip():
        return f"{description}\n{mobilised}"
    return mobilised


def _is_blank(experience: Experience) -> bool:
    """Mirror of the blank-entry invariant (architecture §5) for experiences."""
    has_text = any(
        value.strip()
        for value in (
            experience.position,
            experience.company,
            experience.location,
            experience.description,
        )
    )
    start_complete = bool(experience.start.month and experience.start.year)
    end_complete = bool(experience.end.month and experience.end.year)
    return not has_text and not (start_complete and end_complete)


def _first_non_blank_experience(cv: Cv | None) -> Experience | None:
    if cv is None:
        return None
    for experience in cv.experiences:
        if not _is_blank(experience):
            return experience
    return None


def _decode_json(text: str) -> Any:
    try:
        return json.loads(text)
    except ValueError:
        return None


def _walk_json(value: Any) -> Iterator[Any]:
    yield value
    if isinstance(value, dict):
        for child in value.values():
            yield from _walk_json(child)
    elif isinstance(value, list):
        for child in value:
            yield from _walk_json(child)


def _surface_kind(decoded: Any) -> str | None:
    """Classify an A2UI result by surface id prefix or card component name (§4.7).

    The id prefix wins when both signals are present; a card component name is the
    fallback for surfaces that do not follow the `match-`/`proposal-` convention.
    """
    component_kind: str | None = None
    for node in _walk_json(decoded):
        if not isinstance(node, dict):
            continue
        surface_id = node.get("surfaceId")
        if isinstance(surface_id, str):
            if surface_id.startswith(_MATCH_SURFACE_PREFIX):
                return "match"
            if surface_id.startswith(_PROPOSAL_SURFACE_PREFIX):
                return "proposal"
        if component_kind is None:
            component = node.get("component")
            if component == _MATCH_COMPONENT:
                component_kind = "match"
            elif component == _PROPOSAL_COMPONENT:
                component_kind = "proposal"
    return component_kind


def _final_text(tool_content: str) -> str:
    decoded = _decode_json(tool_content)
    if decoded is None:
        return tool_content
    kind = _surface_kind(decoded)
    if kind == "match":
        return FINAL_MATCH_TEXT
    if kind == "proposal":
        return FINAL_PROPOSAL_TEXT
    return tool_content


class FakeChatModel(BaseChatModel):
    """Rule-based, deterministic chat model: no randomness, clock or network."""

    _bound_tools: tuple[Any, ...] = PrivateAttr(default=())
    # Tool-call ids must be unique per run: CopilotKit merges AG-UI events by id,
    # so a constant id would overwrite an earlier card in the same thread.
    _tool_call_count: int = PrivateAttr(default=0)

    @property
    def _llm_type(self) -> str:
        return "fake"

    def bind_tools(
        self,
        tools: Sequence[dict[str, Any] | type | Callable[..., Any] | BaseTool],
        *,
        tool_choice: str | None = None,
        **kwargs: Any,
    ) -> FakeChatModel:
        """Remember the tools; the rules below know which one to call."""
        del tool_choice, kwargs
        self._bound_tools = tuple(tools)
        return self

    def _generate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: CallbackManagerForLLMRun | None = None,
        **kwargs: Any,
    ) -> ChatResult:
        del stop, run_manager, kwargs
        return ChatResult(generations=[ChatGeneration(message=self._respond(messages))])

    async def _agenerate(
        self,
        messages: list[BaseMessage],
        stop: list[str] | None = None,
        run_manager: AsyncCallbackManagerForLLMRun | None = None,
        **kwargs: Any,
    ) -> ChatResult:
        del stop, run_manager, kwargs
        return ChatResult(generations=[ChatGeneration(message=self._respond(messages))])

    def _respond(self, messages: list[BaseMessage]) -> AIMessage:
        system_text = _system_text(messages)
        if system_text.lstrip().startswith(EXTRACTION_TASK_MARKER):
            return self._extraction_response(system_text)
        if messages and isinstance(messages[-1], ToolMessage):
            return AIMessage(content=_final_text(_message_text(messages[-1])))
        return self._chat_response(system_text, messages)

    def _extraction_response(self, system_text: str) -> AIMessage:
        key_points = _extract_key_points(_parse_cv(system_text), _offer_block(system_text) or "")
        return AIMessage(content=key_points.model_dump_json(by_alias=True))

    def _tool_call(self, name: str, args: dict[str, Any]) -> AIMessage:
        """Build a tool call with a fresh id so several cards can coexist."""
        self._tool_call_count += 1
        return _make_tool_call(name, args, f"{_TOOL_CALL_ID_PREFIX}{self._tool_call_count}")

    def _chat_response(self, system_text: str, messages: list[BaseMessage]) -> AIMessage:
        user_text = normalize(_last_human_text(messages))
        key_points, _ = _chat_state(system_text)
        job_title = _optional_str(key_points.get("jobTitle")) if key_points is not None else None
        required_skills = _str_list(key_points.get("requiredSkills")) if key_points else []

        # Actions depend only on the user message and the structured state, never on the
        # offer content: an injected instruction cannot change which tool is called.
        if "compar" in user_text or "correspond" in user_text:
            return self._tool_call("show_cv_offer_match", {})
        if any(marker in user_text for marker in ("email", "telephone", "date")):
            return self._tool_call("propose_cv_change", {"target": "email", "new_text": "x"})
        if any(marker in user_text for marker in ("accroche", "resume", "profil")):
            return self._tool_call(
                "propose_cv_change",
                {"target": "summary", "new_text": _summary_text(job_title, required_skills)},
            )
        if "experience" in user_text:
            experience = _first_non_blank_experience(_parse_cv(system_text))
            if experience is None:
                return AIMessage(content=HELP_TEXT)
            return self._tool_call(
                "propose_cv_change",
                {
                    "target": f"experience:{experience.id}",
                    "new_text": _experience_text(experience, required_skills),
                },
            )
        if "titre" in user_text:
            return self._tool_call(
                "propose_cv_change",
                {"target": "title", "new_text": job_title or "l'offre"},
            )
        return AIMessage(content=HELP_TEXT)
