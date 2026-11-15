import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import cvFull from "../contracts/fixtures/cv-full.json";
import expectations from "../contracts/fixtures/expectations.json";
import offerDemo from "../contracts/fixtures/offer-demo.json";
import { urls } from "./ports";

/** `localStorage` envelope from architecture §4.1 (shared by every e2e spec). */
const PERSISTENCE_KEY = "atelier-cv/v1";

/**
 * Test key injected in stack A only (architecture §8 « Piles e2e »). It is a
 * canary, not a secret: it must never reach the browser, a response body, the
 * AG-UI state or the agent log (NFR2).
 */
const CANARY = "e2e-canary-0123456789abcdef";

/** Resource types whose body can carry application data or compiled modules. */
const CAPTURED_RESOURCE_TYPES = new Set(["document", "script", "stylesheet", "fetch", "xhr"]);

interface ActiveOfferFixture {
  id: string;
  source: { kind: "url"; url: string };
  analyzedAt: string;
  content: string;
  truncated: boolean;
  cvWasEmpty: boolean;
  keyPoints: typeof expectations.offerDemo;
}

function demoOffer(): ActiveOfferFixture {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    source: { kind: "url", url: offerDemo.url },
    analyzedAt: "2026-11-13T09:42:00Z",
    content: offerDemo.text,
    truncated: false,
    cvWasEmpty: false,
    keyPoints: expectations.offerDemo,
  };
}

async function seedStorage(page: Page): Promise<void> {
  await page.addInitScript(
    ({ key, envelope }) => {
      window.localStorage.setItem(key, JSON.stringify(envelope));
    },
    {
      key: PERSISTENCE_KEY,
      envelope: { schemaVersion: 1, cv: cvFull, offer: demoOffer() },
    },
  );
}

/** All files under `.next/static`, as [relative path, utf8 content] pairs. */
function staticFiles(): Array<{ path: string; content: string }> {
  const root = resolve(process.cwd(), ".next/static");
  const files: Array<{ path: string; content: string }> = [];

  function walk(directory: string): void {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const fullPath = join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        files.push({ path: fullPath, content: readFileSync(fullPath, "utf8") });
      }
    }
  }

  walk(root);
  return files;
}

test.describe.configure({ timeout: 120_000 });

test.beforeEach(async ({ request }) => {
  await expect
    .poll(
      async () => {
        try {
          return (await request.get(`${urls.agentA}/health`)).ok();
        } catch {
          return false;
        }
      },
      { timeout: 30_000 },
    )
    .toBeTruthy();
});

test("serves a Content-Security-Policy that blocks remote images and off-origin connections", async ({
  request,
  baseURL,
}) => {
  const response = await request.get(baseURL ?? urls.nextA);

  expect(response.ok()).toBeTruthy();
  const csp = response.headers()["content-security-policy"];
  expect(csp).toBeDefined();
  expect(csp).toContain("default-src 'self'");
  expect(csp).toContain("script-src 'self' 'unsafe-inline'");
  expect(csp).toContain("style-src 'self' 'unsafe-inline'");
  expect(csp).toContain("img-src 'self' data: blob:");
  expect(csp).toContain("connect-src 'self'");
  expect(csp).toContain("object-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("base-uri 'self'");
});

test("only talks to the application origin and never exposes the canary", async (
  { page, baseURL },
  testInfo,
) => {
  const appOrigin = new URL(baseURL ?? urls.nextA).origin;
  const requestUrls: string[] = [];
  const requestBodies: string[] = [];
  const responseBodies: string[] = [];
  const unreadableResponses: string[] = [];
  const pendingResponses: Array<Promise<void>> = [];

  page.on("request", (request) => {
    requestUrls.push(request.url());
    const postData = request.postData();
    if (postData !== null) {
      requestBodies.push(`${request.url()}\n${postData}`);
    }
  });

  page.on("response", (response) => {
    if (!CAPTURED_RESOURCE_TYPES.has(response.request().resourceType())) {
      return;
    }
    pendingResponses.push(
      response
        .text()
        .then((body) => {
          responseBodies.push(`${response.url()}\n${body}`);
        })
        .catch(() => {
          // A streamed/aborted response has no readable body; the request URL
          // and the other captures still cover the canary check. The URL is
          // recorded so a fully skipped AG-UI stream stays visible.
          unreadableResponses.push(response.url());
        }),
    );
  });

  await seedStorage(page);
  await page.goto("/");

  // Exercise both surfaces that send data: the CV editor and an AG-UI run.
  await page
    .getByRole("region", { name: "Éditeur du CV" })
    .getByRole("textbox", { name: "Résumé / accroche", exact: true })
    .fill("Résumé vérifié par privacy.spec.ts.");
  await page.getByRole("button", { name: "Comparer mon CV à l'offre" }).click();
  await expect(
    page.getByRole("heading", { level: 3, name: "Correspondance avec l'offre" }),
  ).toBeVisible();
  await page.getByPlaceholder("Demandez une comparaison ou une reformulation…").fill(
    "Proposer une accroche adaptée",
  );
  await page.getByRole("button", { name: "Envoyer" }).click();
  await expect(
    page.getByRole("article").filter({
      has: page.getByRole("heading", { name: "Proposition de modification" }),
    }),
  ).toHaveCount(1);

  await page.waitForLoadState("networkidle");
  await Promise.allSettled(pendingResponses);

  // NFR4: every browser HTTP(S) request stays on the application origin.
  const offOrigin = requestUrls.filter((url) => {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return false;
    }
    return parsed.origin !== appOrigin;
  });
  expect(offOrigin, `off-origin requests: ${offOrigin.join(", ")}`).toEqual([]);

  // NFR2: the canary appears in no captured request body (AG-UI state included),
  // no captured response body, no built client asset, and no agent log.
  expect(requestBodies.length).toBeGreaterThan(0);
  expect(responseBodies.length).toBeGreaterThan(0);

  const agUiBodies = requestBodies.filter((body) => body.includes("/api/copilotkit"));
  expect(agUiBodies.length, "an AG-UI request must carry the shared state").toBeGreaterThan(0);

  // Findings #122/#123: an unreadable SSE stream is not a pass. If AG-UI
  // requests were sent but no AG-UI response body could be read, the canary was
  // never checked on that stream, so the test fails instead of leaving only an
  // annotation behind.
  const readableAgUiBodies = responseBodies.filter((body) =>
    body.startsWith(`${appOrigin}/api/copilotkit`),
  );
  expect(
    readableAgUiBodies.length,
    `AG-UI requests were sent (${agUiBodies.length}) but no AG-UI response body could be read; the canary is not checked on that stream. Unreadable: ${unreadableResponses
      .filter((url) => url.includes("/api/copilotkit"))
      .join(", ")}`,
  ).toBeGreaterThan(0);

  for (const body of [...requestBodies, ...responseBodies]) {
    expect(body).not.toContain(CANARY);
  }

  // A streamed SSE response may have no readable body. Surface how many were
  // skipped so a partially uninspected stream is visible in the report.
  if (unreadableResponses.length > 0) {
    const unreadableAgUi = unreadableResponses.filter((url) => url.includes("/api/copilotkit"));
    testInfo.annotations.push({
      type: "unreadable response bodies",
      description: `${unreadableResponses.length} response(s) unreadable (${unreadableAgUi.length} AG-UI): ${unreadableResponses.join(", ")}`,
    });
  }

  const staticAssets = staticFiles();
  expect(staticAssets.length).toBeGreaterThan(0);
  for (const asset of staticAssets) {
    expect(asset.path).not.toContain(CANARY);
    expect(asset.content, `canary in ${asset.path}`).not.toContain(CANARY);
  }

  const agentLog = resolve(process.cwd(), "test-results/agent-a.log");
  expect(existsSync(agentLog), "test-results/agent-a.log must exist").toBe(true);
  expect(readFileSync(agentLog, "utf8")).not.toContain(CANARY);
});
