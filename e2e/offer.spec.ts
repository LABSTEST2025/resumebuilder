import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Page } from "@playwright/test";

import cvFull from "../contracts/fixtures/cv-full.json";
import expectations from "../contracts/fixtures/expectations.json";
import { urls } from "./ports";

/** `localStorage` envelope from architecture §4.1 (shared by every e2e spec). */
const PERSISTENCE_KEY = "atelier-cv/v1";

const LUMEN_FIXTURE = `${urls.fixtures}/offers/offre-lumen.html`;

/** Same shape as `contracts/fixtures/expectations.json#offerDemo`. */
type KeyPoints = typeof expectations.offerDemo;

test.describe.configure({ timeout: 120_000 });

/**
 * The pasted text is derived from the e2e offer fixture instead of being
 * duplicated: if the demo offer changes, this text follows the same file that
 * Crawl4AI fetches (human instruction on CA6).
 */
function fixtureOfferText(): string {
  const path = resolve(process.cwd(), "e2e/fixtures/offers/offre-lumen.html");
  const html = readFileSync(path, "utf8");
  const body = html
    .replace(/^[\s\S]*<body[^>]*>/i, "")
    .replace(/<\/body>[\s\S]*$/i, "");
  const block = /<(h1|h2|p|li)[^>]*>([\s\S]*?)<\/\1>/gi;
  const lines: string[] = [];
  let match = block.exec(body);
  while (match !== null) {
    const text = decodeEntities(match[2] ?? "")
      .replace(/\s+/g, " ")
      .trim();
    if (text !== "") {
      lines.push(text);
    }
    match = block.exec(body);
  }
  return lines.join("\n");
}

function decodeEntities(text: string): string {
  return text
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

/**
 * Seeds the persisted envelope once. The guard matters for the reload test:
 * `addInitScript` runs on every navigation, and must not wipe the offer that
 * the application just saved (FR19).
 */
async function seedStorage(page: Page): Promise<void> {
  await page.addInitScript(
    ({ key, envelope }) => {
      if (window.localStorage.getItem(key) === null) {
        window.localStorage.setItem(key, JSON.stringify(envelope));
      }
    },
    { key: PERSISTENCE_KEY, envelope: { schemaVersion: 1, cv: cvFull, offer: null } },
  );
}

async function openOfferTab(page: Page): Promise<void> {
  await page.getByRole("tab", { name: /^Offre/ }).click();
}

async function submitUrl(page: Page, url: string): Promise<void> {
  await page.getByLabel("Lien de l'offre").fill(url);
  await page.getByRole("button", { name: "Analyser l'offre" }).click();
}

async function expectKeyPoints(page: Page, keyPoints: KeyPoints): Promise<void> {
  await expect(
    page.getByRole("heading", { level: 3, name: keyPoints.jobTitle }),
  ).toBeVisible({ timeout: 90_000 });

  const active = page.getByRole("region", { name: "Offre active" });
  await expect(active.getByText(keyPoints.company, { exact: true })).toBeVisible();
  await expect(active.getByText(keyPoints.location, { exact: true })).toBeVisible();
  await expect(active.getByText(keyPoints.contractType, { exact: true })).toBeVisible();

  for (const item of [
    ...keyPoints.missions,
    ...keyPoints.requiredSkills,
    ...keyPoints.preferredSkills,
    ...keyPoints.keywords,
    ...keyPoints.cvHighlights,
  ]) {
    await expect(active.getByText(item, { exact: true }).first()).toBeVisible();
  }
}

// Playwright considers a stack ready as soon as Next answers; the Python agent
// can still be starting. Wait for its health endpoint so the first analysis is
// not a spurious "agent unreachable".
test.beforeEach(async ({ request }, testInfo) => {
  test.skip(testInfo.project.name !== "main", "offer.spec.ts runs on the main stack");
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

test("fetches the local offer through Crawl4AI and shows its key points and source", async ({
  page,
}) => {
  await seedStorage(page);
  await page.goto("/");
  await openOfferTab(page);

  await submitUrl(page, LUMEN_FIXTURE);
  await expectKeyPoints(page, expectations.offerDemo);

  const active = page.getByRole("region", { name: "Offre active" });
  const source = active.getByRole("link", {
    name: /^Ouvrir l'offre d'origine sur 127\.0\.0\.1 \(nouvel onglet\)$/,
  });
  await expect(source).toHaveAttribute("href", LUMEN_FIXTURE);
  await expect(source).toHaveAttribute("target", "_blank");
  await expect(source).toHaveAttribute("rel", "noopener noreferrer");
  await expect(source).toHaveAttribute("title", LUMEN_FIXTURE);
});

test("refuses a link-local address even with the localhost test option", async ({ page }) => {
  await seedStorage(page);
  await page.goto("/");
  await openOfferTab(page);

  await submitUrl(page, "http://169.254.169.254/");

  const alert = page.getByRole("alert").filter({ hasText: "Adresse non autorisée" });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText(
    "Cette adresse mène à un réseau local ou privé. Vous pouvez coller le texte de l'offre ci-dessous.",
  );
  await expect(page.getByLabel("Lien de l'offre")).toHaveValue("http://169.254.169.254/");
  await expect(page.getByLabel("Texte de l'offre")).toBeFocused();
});

test("refuses a redirect whose target is a link-local address", async ({ page }) => {
  await seedStorage(page);
  await page.goto("/");
  await openOfferTab(page);

  await submitUrl(page, `${urls.fixtures}/offers/redirect-169`);

  const alert = page.getByRole("alert").filter({ hasText: "Adresse non autorisée" });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText(
    "Cette adresse mène à un réseau local ou privé. Vous pouvez coller le texte de l'offre ci-dessous.",
  );
  await expect(page.getByLabel("Texte de l'offre")).toBeFocused();
});

test("reports an unreachable site and opens the paste fallback", async ({ page }) => {
  await seedStorage(page);
  await page.goto("/");
  await openOfferTab(page);

  await submitUrl(page, "http://offre.invalid/");

  const alert = page.getByRole("alert").filter({ hasText: "Site injoignable" });
  await expect(alert).toBeVisible({ timeout: 60_000 });
  await expect(alert).toContainText("Vérifiez l'adresse ou collez le texte de l'offre ci-dessous.");
  await expect(page.getByLabel("Texte de l'offre")).toBeFocused();
});

test("gives exactly the same key points when the fixture text is pasted", async ({
  page,
  request,
}) => {
  // Reference run: the same fixture through the URL path (Crawl4AI + fake model).
  const response = await request.post("/api/offer/analyze", {
    data: { source: { kind: "url", url: LUMEN_FIXTURE }, cv: cvFull },
  });
  expect(response.ok()).toBeTruthy();
  const payload = (await response.json()) as { offer: { keyPoints: KeyPoints } };

  const pastedText = fixtureOfferText();
  expect(pastedText).toContain("Poste : Développeur·se full-stack React / Python");
  expect(pastedText).toContain("Compétences requises");

  await seedStorage(page);
  await page.goto("/");
  await openOfferTab(page);

  await page.getByRole("button", { name: "Coller le texte de l'offre à la place" }).click();
  await page.getByLabel("Texte de l'offre").fill(pastedText);
  await page.getByRole("button", { name: "Analyser le texte" }).click();

  await expectKeyPoints(page, payload.offer.keyPoints);
  await expect(page.getByRole("region", { name: "Offre active" }).getByText("Texte collé")).toBeVisible();
});

test("refuses a pasted text longer than 50 000 characters", async ({ page }) => {
  await seedStorage(page);
  await page.goto("/");
  await openOfferTab(page);

  await page.getByRole("button", { name: "Coller le texte de l'offre à la place" }).click();
  await page.getByLabel("Texte de l'offre").fill("a".repeat(50_001));

  await expect(page.getByText("50 001 / 50 000 caractères")).toBeVisible();
  await expect(
    page.getByText(
      "Le texte dépasse 50 000 caractères (50 001). Raccourcissez-le avant l'analyse.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Analyser le texte" })).toBeDisabled();
  // The refusal is inline: no alert banner inside the Offer tab.
  await expect(page.locator("#panel-offer").getByRole("alert")).toHaveCount(0);
});

test("keeps the active offer after a reload", async ({ page }) => {
  await seedStorage(page);
  await page.goto("/");
  await openOfferTab(page);

  const pastedText = fixtureOfferText();
  await page.getByRole("button", { name: "Coller le texte de l'offre à la place" }).click();
  await page.getByLabel("Texte de l'offre").fill(pastedText);
  await page.getByRole("button", { name: "Analyser le texte" }).click();
  await expectKeyPoints(page, expectations.offerDemo);

  await page.reload();
  await openOfferTab(page);

  await expectKeyPoints(page, expectations.offerDemo);
  await expect(
    page.getByText(
      "Aucune offre active. Collez le lien d'une offre d'emploi : ses points clés s'afficheront ici et l'assistant pourra comparer votre CV.",
    ),
  ).toHaveCount(0);
});