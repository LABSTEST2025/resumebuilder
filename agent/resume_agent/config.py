"""Configuration of the agent, read once from the environment."""

from __future__ import annotations

import logging
from collections.abc import Mapping, MutableMapping
from typing import Final, Literal

from pydantic import BaseModel, ConfigDict, SecretStr

type StartupMessage = tuple[int, str]

PRIVACY_DEFAULTS: Final[Mapping[str, str]] = {
    "COPILOTKIT_TELEMETRY_DISABLED": "true",
    "CRAWL4AI_NO_CLOUD_NOTICE": "1",
    "LANGSMITH_TRACING": "false",
    "LANGCHAIN_TRACING_V2": "false",
    "ANONYMIZED_TELEMETRY": "false",
}

WARNING_MISSING_KEY_MESSAGE: Final[str] = (
    "Avertissement : OPENROUTER_API_KEY n'est pas définie. "
    "Le chat et l'analyse d'offre afficheront « Modèle non configuré »."
)
FETCHER_FIRECRAWL_MESSAGE: Final[str] = "Récupération des offres : Firecrawl."
FETCHER_CRAWL4AI_MESSAGE: Final[str] = "Récupération des offres : Crawl4AI (local)."
FAKE_MODEL_MESSAGE: Final[str] = (
    "Faux modèle déterministe actif (tests) : aucune requête vers un fournisseur."
)
LOCALHOST_MESSAGE: Final[str] = (
    "Option de test active : les adresses localhost sont autorisées pour la récupération "
    "d'offres. Ne pas utiliser hors tests."
)


class Settings(BaseModel):
    """Immutable settings, read once from the environment."""

    model_config = ConfigDict(frozen=True)

    llm_mode: Literal["openrouter", "fake"] = "openrouter"
    openrouter_api_key: SecretStr | None = None
    openrouter_model: str = "openai/gpt-5.5"
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    firecrawl_api_key: SecretStr | None = None
    offer_fetch_allow_localhost: bool = False
    agent_port: int = 8123

    @classmethod
    def from_env(cls, environ: Mapping[str, str]) -> Settings:
        """Build the settings from the environment variables."""
        return cls.model_validate(
            {
                "llm_mode": environ.get("LLM_MODE", "openrouter"),
                "openrouter_api_key": _secret_or_none(environ.get("OPENROUTER_API_KEY")),
                "openrouter_model": environ.get("OPENROUTER_MODEL", "openai/gpt-5.5"),
                "openrouter_base_url": environ.get(
                    "OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1"
                ),
                "firecrawl_api_key": _secret_or_none(environ.get("FIRECRAWL_API_KEY")),
                "offer_fetch_allow_localhost": environ.get("OFFER_FETCH_ALLOW_LOCALHOST", "0"),
                "agent_port": environ.get("AGENT_PORT", "8123"),
            }
        )


def _secret_or_none(value: str | None) -> SecretStr | None:
    """Return a secret, or ``None`` for an absent or empty value."""
    if not value:
        return None
    return SecretStr(value)


def apply_privacy_defaults(environ: MutableMapping[str, str]) -> None:
    """Set telemetry defaults without overriding an existing value."""
    for key, value in PRIVACY_DEFAULTS.items():
        environ.setdefault(key, value)


def startup_messages(settings: Settings) -> list[StartupMessage]:
    """Return the French startup messages with their level, never containing a secret value.

    The missing-key message is a warning: an operator filtering on WARNING must not
    miss it, while the other messages stay informational.
    """
    messages: list[StartupMessage] = []
    if settings.llm_mode != "fake" and not settings.openrouter_api_key:
        messages.append((logging.WARNING, WARNING_MISSING_KEY_MESSAGE))
    if settings.firecrawl_api_key:
        messages.append((logging.INFO, FETCHER_FIRECRAWL_MESSAGE))
    else:
        messages.append((logging.INFO, FETCHER_CRAWL4AI_MESSAGE))
    if settings.llm_mode == "fake":
        messages.append((logging.INFO, FAKE_MODEL_MESSAGE))
    if settings.offer_fetch_allow_localhost:
        messages.append((logging.INFO, LOCALHOST_MESSAGE))
    return messages
