import { expect, test } from "@playwright/test";

import { urls } from "./ports";

const AGENT_HEALTH_URLS = [`${urls.agentA}/health`, `${urls.agentB}/health`];

test("the app starts on the project stack", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Atelier CV");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("heading", { name: "Atelier CV" })).toBeVisible();
});

test("both agents report the fake model and the local fetcher", async ({ request }) => {
  for (const url of AGENT_HEALTH_URLS) {
    const response = await request.get(url);
    expect(response.ok()).toBeTruthy();
    const body = await response.text();
    expect(body).not.toContain("e2e-canary");
    expect(body).not.toContain("test-openrouter-key");
    const health = JSON.parse(body) as {
      status: string;
      llmMode: string;
      fetcher: string;
    };
    expect(health.status).toBe("ok");
    expect(health.llmMode).toBe("fake");
    expect(health.fetcher).toBe("crawl4ai");
  }
});
