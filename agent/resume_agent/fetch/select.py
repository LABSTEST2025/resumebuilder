"""Select the offer fetcher from the configuration."""

from __future__ import annotations

from resume_agent.config import Settings
from resume_agent.fetch.crawl4ai_fetcher import Crawl4AIFetcher
from resume_agent.fetch.firecrawl_fetcher import FirecrawlFetcher
from resume_agent.fetch.ports import OfferFetcher
from resume_agent.fetch.safe_http import SafeHttpClient
from resume_agent.fetch.url_guard import GuardPolicy


def select_fetcher(settings: Settings, *, http: SafeHttpClient) -> OfferFetcher:
    """Return Firecrawl when a key is configured, Crawl4AI otherwise (FR14).

    Firecrawl is never constructed without a key.  Its URL validation always
    requires a public address: the localhost option only exists for the local
    Crawl4AI browser used by the e2e tests.

    The guarded client is shared with the Crawl4AI fetcher, so its policy must
    be the one derived from the settings: otherwise the pre-validation and the
    redirect/sub-resource validation would disagree (FR15).
    """
    key = settings.firecrawl_api_key
    if key is not None and key.get_secret_value().strip():
        return FirecrawlFetcher(key, policy=GuardPolicy(allow_localhost=False))
    policy = GuardPolicy(allow_localhost=settings.offer_fetch_allow_localhost)
    if http.policy != policy:
        raise ValueError(
            "select_fetcher: the SafeHttpClient policy must match the settings "
            f"(client={http.policy!r}, settings={policy!r})"
        )
    return Crawl4AIFetcher(http, policy)
