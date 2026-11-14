"""The e2e canary must not match the patterns of check-no-secrets."""

import re
from pathlib import Path

PLAYWRIGHT_CONFIG = Path(__file__).resolve().parents[4] / "playwright.config.ts"

KEY_PATTERNS = (
    re.compile(r"sk-or-v1-[A-Za-z0-9]{20,}"),
    re.compile(r"fc-[A-Za-z0-9]{20,}"),
)


def test_canary_is_not_a_key_pattern() -> None:
    source = PLAYWRIGHT_CONFIG.read_text(encoding="utf-8")
    canary = re.search(r"e2e-canary-[A-Za-z0-9]+", source)
    assert canary is not None
    for pattern in KEY_PATTERNS:
        assert not pattern.search(canary.group(0))


def test_e2e_agents_receive_firecrawl_key_empty() -> None:
    source = PLAYWRIGHT_CONFIG.read_text(encoding="utf-8")
    assert source.count('FIRECRAWL_API_KEY: ""') == 2
