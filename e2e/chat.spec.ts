import { expect, test, type Page } from "@playwright/test";

import cvFull from "../contracts/fixtures/cv-full.json";
import expectations from "../contracts/fixtures/expectations.json";
import offerDemo from "../contracts/fixtures/offer-demo.json";
import { urls } from "./ports";

/** `localStorage` envelope from architecture §4.1 (shared by every e2e spec). */
const PERSISTENCE_KEY = "atelier-cv/v1";

const NO_OFFER_TEXT =
  "Aucune offre active. Analysez une offre dans l'onglet Offre, puis redemandez la comparaison.";
const INVALID_TARGET_TEXT =
  "Je ne peux pas proposer de modification pour cette partie du CV. Je peux modifier le titre, le résumé, les puces d'une expérience, les compétences d'une catégorie ou la description d'un projet.";
/** Deterministic `FakeChatModel` output for the demo offer (architecture §7.6). */
const EXPECTED_SUMMARY =
  "Profil ciblé pour le poste de Développeur·se full-stack React / Python : React, TypeScript, Python.";

/** Match card summary, computed from the shared coverage expectations. */
const fullCoverage = expectations.coverage.find((entry) => entry.cvFixture === "cv-full.json");
if (fullCoverage === undefined) {
  throw new Error("contracts/fixtures/expectations.json must contain the cv-full coverage case");
}
const MATCH_SUMMARY = `${fullCoverage.coveredCount} / ${fullCoverage.requiredCount} compétences requises couvertes`;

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

async function seedStorage(
  page: Page,
  options: { cv?: typeof cvFull; offer?: ActiveOfferFixture | null } = {},
): Promise<void> {
  const cv = options.cv ?? cvFull;
  const offer = options.offer === undefined ? demoOffer() : options.offer;
  await page.addInitScript(
    ({ key, envelope }) => {
      window.localStorage.setItem(key, JSON.stringify(envelope));
    },
    { key: PERSISTENCE_KEY, envelope: { schemaVersion: 1, cv, offer } },
  );
}

async function persistedCv(page: Page): Promise<{ summary?: string }> {
  return page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    if (raw === null) {
      return {};
    }
    const envelope = JSON.parse(raw) as { cv?: { summary?: string } };
    return envelope.cv ?? {};
  }, PERSISTENCE_KEY);
}

async function sendMessage(page: Page, text: string): Promise<void> {
  await page.getByPlaceholder("Demandez une comparaison ou une reformulation…").fill(text);
  await page.getByRole("button", { name: "Envoyer" }).click();
}

function proposalCards(page: Page) {
  return page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Proposition de modification" }) });
}

// Playwright considers a stack ready as soon as Next answers; the Python agent
// can still be starting. Wait for both health endpoints so the first run is not
// a spurious "agent unreachable" (the suite also runs this spec on stack B).
test.beforeEach(async ({ request }) => {
  for (const agent of [urls.agentA, urls.agentB]) {
    await expect
      .poll(
        async () => {
          try {
            return (await request.get(`${agent}/health`)).ok();
          } catch {
            return false;
          }
        },
        { timeout: 30_000 },
      )
      .toBeTruthy();
  }
});

test("compares, proposes, accepts and refuses from the assistant", async ({ page }) => {
  await seedStorage(page);
  await page.goto("/");

  await expect(
    page.getByText("Lit votre CV et l'offre : Développeur·se full-stack React / Python"),
  ).toBeVisible();

  await page.getByRole("button", { name: "Comparer mon CV à l'offre" }).click();

  await expect(
    page.getByRole("heading", { level: 3, name: "Correspondance avec l'offre" }),
  ).toBeVisible();
  await expect(page.getByText(MATCH_SUMMARY)).toBeVisible();

  await sendMessage(page, "Proposer une accroche adaptée");
  await expect(proposalCards(page)).toHaveCount(1);

  const first = proposalCards(page).first();
  await expect(first.getByText(EXPECTED_SUMMARY)).toBeVisible();
  await first.getByRole("button", { name: /^Accepter la proposition/ }).click();
  await expect(first.getByText(/Acceptée/)).toBeVisible();
  await expect
    .poll(async () => (await persistedCv(page)).summary)
    .toBe(EXPECTED_SUMMARY);

  await sendMessage(page, "Proposer une accroche adaptée");
  await expect(proposalCards(page)).toHaveCount(2);

  const second = proposalCards(page).last();
  const beforeRefusal = await persistedCv(page);
  await second.getByRole("button", { name: /^Refuser la proposition/ }).click();
  await expect(second.getByText("Refusée")).toBeVisible();
  expect(await persistedCv(page)).toEqual(beforeRefusal);
});

test("answers an unsupported proposal target with text and no card", async ({ page }) => {
  await seedStorage(page);
  await page.goto("/");

  await sendMessage(page, "changer mon email");

  await expect(page.getByText(INVALID_TARGET_TEXT)).toBeVisible();
  await expect(proposalCards(page)).toHaveCount(0);
});

test("answers without an active offer with the imposed text and no card", async ({ page }) => {
  await seedStorage(page, { offer: null });
  await page.goto("/");

  await expect(page.getByText("Lit votre CV. Aucune offre active.")).toBeVisible();
  await page.getByRole("button", { name: "Comparer mon CV à l'offre" }).click();

  await expect(page.getByText(NO_OFFER_TEXT)).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 3, name: "Correspondance avec l'offre" }),
  ).toHaveCount(0);
});

test("shows the retry alert when the CopilotKit route fails and resends the last message", async ({
  page,
}) => {
  await seedStorage(page);

  let runCalls = 0;
  let failNextRun = true;
  await page.route("**/api/copilotkit/agent/*/run", async (route) => {
    runCalls += 1;
    if (failNextRun) {
      failNextRun = false;
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "run failed" }),
      });
      return;
    }
    await route.continue();
  });

  await page.goto("/");
  await sendMessage(page, "Comparer mon CV à l'offre");

  const alert = page.getByRole("alert").filter({ hasText: "Assistant injoignable" });
  await expect(alert).toBeVisible();
  await expect(alert.getByRole("button", { name: "Réessayer" })).toBeVisible();

  const callsBeforeRetry = runCalls;
  await alert.getByRole("button", { name: "Réessayer" }).click();

  await expect.poll(() => runCalls).toBeGreaterThan(callsBeforeRetry);
  await expect(
    page.getByRole("heading", { level: 3, name: "Correspondance avec l'offre" }),
  ).toBeVisible();
});
