"""Unit tests for the fetcher selection (FR14, CA7)."""

from __future__ import annotations

import pytest
from pydantic import SecretStr

from resume_agent.config import Settings
from resume_agent.fetch import select as select_module
from resume_agent.fetch.crawl4ai_fetcher import Crawl4AIFetcher
from resume_agent.fetch.safe_http import SafeHttpClient
from resume_agent.fetch.url_guard import GuardPolicy


def _http(policy: GuardPolicy | None = None) -> SafeHttpClient:
    return SafeHttpClient(policy if policy is not None else GuardPolicy())


def test_without_a_key_crawl4ai_is_selected_and_firecrawl_is_never_built(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    built: list[tuple[tuple[object, ...], dict[str, object]]] = []

    def spy(*args: object, **kwargs: object) -> object:
        built.append((args, kwargs))
        raise AssertionError("Firecrawl must not be constructed without a key")

    monkeypatch.setattr(select_module, "FirecrawlFetcher", spy)

    fetcher = select_module.select_fetcher(Settings(), http=_http())

    assert isinstance(fetcher, Crawl4AIFetcher)
    assert fetcher.name == "crawl4ai"
    assert built == []


def test_an_empty_key_is_treated_as_no_key(monkeypatch: pytest.MonkeyPatch) -> None:
    built: list[object] = []

    def spy(*args: object, **kwargs: object) -> object:
        del args, kwargs
        built.append(object())
        raise AssertionError("Firecrawl must not be constructed with an empty key")

    monkeypatch.setattr(select_module, "FirecrawlFetcher", spy)
    settings = Settings(firecrawl_api_key=SecretStr("   "))

    fetcher = select_module.select_fetcher(settings, http=_http())

    assert isinstance(fetcher, Crawl4AIFetcher)
    assert built == []


def test_with_a_key_firecrawl_is_selected(monkeypatch: pytest.MonkeyPatch) -> None:
    built: list[tuple[SecretStr, dict[str, object]]] = []

    class SpyFirecrawl:
        name = "firecrawl"

        def __init__(self, key: SecretStr, **kwargs: object) -> None:
            built.append((key, kwargs))

        async def fetch(self, url: str) -> object:
            del url
            raise AssertionError("not used")

    monkeypatch.setattr(select_module, "FirecrawlFetcher", SpyFirecrawl)
    settings = Settings(firecrawl_api_key=SecretStr("fc-test-key"))

    fetcher = select_module.select_fetcher(settings, http=_http())

    assert isinstance(fetcher, SpyFirecrawl)
    assert len(built) == 1
    key, kwargs = built[0]
    assert key.get_secret_value() == "fc-test-key"
    assert kwargs["policy"] == GuardPolicy(allow_localhost=False)


def test_the_localhost_option_is_forwarded_to_crawl4ai(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    built: list[GuardPolicy] = []

    class SpyCrawl4AI:
        name = "crawl4ai"

        def __init__(self, http: SafeHttpClient, policy: GuardPolicy) -> None:
            del http
            built.append(policy)

        async def fetch(self, url: str) -> object:
            del url
            raise AssertionError("not used")

    monkeypatch.setattr(select_module, "Crawl4AIFetcher", SpyCrawl4AI)
    settings = Settings(offer_fetch_allow_localhost=True)

    select_module.select_fetcher(settings, http=_http(GuardPolicy(allow_localhost=True)))

    assert built == [GuardPolicy(allow_localhost=True)]


@pytest.mark.parametrize(
    ("settings_allows_localhost", "client_allows_localhost"),
    [(True, False), (False, True)],
)
def test_a_mismatched_http_policy_is_refused(
    settings_allows_localhost: bool, client_allows_localhost: bool
) -> None:
    settings = Settings(offer_fetch_allow_localhost=settings_allows_localhost)
    http = _http(GuardPolicy(allow_localhost=client_allows_localhost))

    with pytest.raises(ValueError, match="SafeHttpClient policy"):
        select_module.select_fetcher(settings, http=http)
