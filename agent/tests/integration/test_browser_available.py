"""Integration check: Playwright Chromium can render a local raw page."""

import pytest
from playwright.sync_api import sync_playwright


@pytest.mark.integration
def test_chromium_renders_a_local_raw_page() -> None:
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(headless=True)
        page = browser.new_page()
        page.set_content("<html><body><h1>Atelier CV</h1></body></html>")
        assert page.locator("h1").inner_text() == "Atelier CV"
        browser.close()
