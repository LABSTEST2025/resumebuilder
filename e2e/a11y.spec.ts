import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";

import cvFull from "../contracts/fixtures/cv-full.json";
import expectations from "../contracts/fixtures/expectations.json";
import offerDemo from "../contracts/fixtures/offer-demo.json";
import { urls } from "./ports";

/** `localStorage` envelope from architecture §4.1 (shared by every e2e spec). */
const PERSISTENCE_KEY = "atelier-cv/v1";

const LUMEN_FIXTURE = `${urls.fixtures}/offers/offre-lumen.html`;
/** Deterministic `FakeChatModel` output for the demo offer (architecture §7.6). */
const EXPECTED_SUMMARY =
  "Profil ciblé pour le poste de Développeur·se full-stack React / Python : React, TypeScript, Python.";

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
  offer: ActiveOfferFixture | null = demoOffer(),
): Promise<void> {
  await page.addInitScript(
    ({ key, envelope }) => {
      window.localStorage.setItem(key, JSON.stringify(envelope));
    },
    { key: PERSISTENCE_KEY, envelope: { schemaVersion: 1, cv: cvFull, offer } },
  );
}

function section(page: Page, name: string) {
  return page.getByRole("region", { name });
}

function summaryField(page: Page) {
  return section(page, "Éditeur du CV").getByRole("textbox", {
    name: "Résumé / accroche",
    exact: true,
  });
}

/**
 * Reaches `control` only with Tab / Shift+Tab, so the journey proves it is in
 * the tab order (NFR9), then activates it with Enter. Programmatic
 * `locator.focus()` is deliberately not used.
 */
async function tabTo(
  page: Page,
  control: Locator,
  direction: "forward" | "backward" = "forward",
): Promise<void> {
  const key = direction === "backward" ? "Shift+Tab" : "Tab";
  for (let presses = 0; presses < 400; presses += 1) {
    if (await control.evaluate((element) => element === document.activeElement)) {
      return;
    }
    await page.keyboard.press(key);
  }
  await expect(control).toBeFocused();
}

async function activateWithKeyboard(
  page: Page,
  control: Locator,
  direction: "forward" | "backward" = "forward",
): Promise<void> {
  await tabTo(page, control, direction);
  await expect(control).toBeFocused();
  await page.keyboard.press("Enter");
}

/** NFR9: axe-core must report no `serious` or `critical` violation. */
async function expectNoSeriousViolations(page: Page, state: string): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  const blocking = results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      nodes: violation.nodes.map((node) => ({
        target: node.target.join(" "),
        html: node.html,
        data: [...node.any, ...node.all, ...node.none].map((check) => check.data),
      })),
    }));

  expect(blocking, `axe (${state}) violations: ${JSON.stringify(blocking)}`).toEqual([]);
}

async function expectNoHorizontalScroll(page: Page, state: string): Promise<void> {
  const widths = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));

  expect(
    widths.document,
    `${state}: document scrollWidth ${widths.document} > viewport ${widths.viewport}`,
  ).toBeLessThanOrEqual(widths.viewport);
  expect(
    widths.body,
    `${state}: body scrollWidth ${widths.body} > viewport ${widths.viewport}`,
  ).toBeLessThanOrEqual(widths.viewport);
}

// Analysis uses the real Crawl4AI on the local fixture, which stack B refuses.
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

test("has no serious or critical axe violation on S1, S2 and S3", async ({ page }) => {
  await seedStorage(page);
  await page.goto("/");
  await expect(section(page, "Identité")).toBeVisible();
  await expectNoSeriousViolations(page, "S1 filled");

  await page.getByRole("tab", { name: /^Offre/ }).click();
  await page.getByLabel("Lien de l'offre").fill(LUMEN_FIXTURE);
  await page.getByRole("button", { name: "Analyser l'offre" }).click();
  await expect(
    page.getByRole("heading", { level: 3, name: expectations.offerDemo.jobTitle }),
  ).toBeVisible({ timeout: 90_000 });
  await expectNoSeriousViolations(page, "S2 result");

  await page.getByRole("tab", { name: /^CV/ }).click();
  await page.getByRole("button", { name: "Comparer mon CV à l'offre" }).click();
  await expect(
    page.getByRole("heading", { level: 3, name: "Correspondance avec l'offre" }),
  ).toBeVisible();
  await expectNoSeriousViolations(page, "S3 match");

  await page.getByPlaceholder("Demandez une comparaison ou une reformulation…").fill(
    "Proposer une accroche adaptée",
  );
  await page.getByRole("button", { name: "Envoyer" }).click();
  await expect(
    page.getByRole("article").filter({
      has: page.getByRole("heading", { name: "Proposition de modification" }),
    }),
  ).toHaveCount(1);
  await expectNoSeriousViolations(page, "S3 proposal-pending");
});

test("completes add, move, export, analyse, send and Accepter with the keyboard only", async ({
  page,
}) => {
  await seedStorage(page, null);
  await page.goto("/");

  // NFR9: the first focusable elements are reachable with Tab, in visual order.
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Aller à l'assistant" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Aller au contenu" })).toBeFocused();

  // Add an experience, then type in the first field that receives focus.
  const experiences = section(page, "Expériences");
  await activateWithKeyboard(
    page,
    experiences.getByRole("button", { name: "Ajouter une expérience" }),
  );
  await expect(experiences.getByLabel("Poste")).toHaveCount(3);
  await expect(experiences.getByLabel("Poste").last()).toBeFocused();
  await page.keyboard.type("Expérience clavier");

  // Move it up with the keyboard. The move buttons precede the fields in the
  // DOM (and visually), so Shift+Tab reaches them without programmatic focus.
  await activateWithKeyboard(
    page,
    experiences.getByRole("button", { name: "Monter : Expérience clavier" }),
    "backward",
  );
  await expect(experiences.getByLabel("Poste").nth(1)).toHaveValue("Expérience clavier");

  // Export the PDF with the keyboard.
  const downloadPromise = page.waitForEvent("download");
  await activateWithKeyboard(page, page.getByRole("button", { name: "Exporter en PDF" }));
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("CV-Camille-Martin.pdf");

  // Analyse the local offer with the keyboard. Only the selected tab is in the
  // tab order (ARIA tabs pattern), so Tab reaches « CV » then ArrowRight
  // activates « Offre ».
  await tabTo(page, page.getByRole("tab", { name: /^CV/ }));
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: /^Offre/ })).toBeFocused();
  const urlField = page.getByLabel("Lien de l'offre");
  await tabTo(page, urlField);
  await page.keyboard.type(LUMEN_FIXTURE);
  await activateWithKeyboard(page, page.getByRole("button", { name: "Analyser l'offre" }));
  await expect(
    page.getByRole("heading", { level: 3, name: expectations.offerDemo.jobTitle }),
  ).toBeVisible({ timeout: 90_000 });

  // Send a message with the keyboard, from the offer result to the assistant.
  const input = page.getByPlaceholder("Demandez une comparaison ou une reformulation…");
  await tabTo(page, input);
  await page.keyboard.type("Proposer une accroche adaptée");
  await activateWithKeyboard(page, page.getByRole("button", { name: "Envoyer" }));

  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Proposition de modification" }) })
    .first();
  await expect(card).toBeVisible();
  await activateWithKeyboard(
    page,
    card.getByRole("button", { name: /^Accepter la proposition/ }),
    "backward",
  );

  await expect(card.getByText(/Acceptée/)).toBeVisible();

  // The CV editor lives in the hidden « CV » panel while « Offre » is active.
  // Return there with the tabs pattern, then check the accepted summary.
  await tabTo(page, page.getByRole("tab", { name: /^Offre/ }), "backward");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("tab", { name: /^CV/ })).toBeFocused();
  await expect(summaryField(page)).toHaveValue(EXPECTED_SUMMARY);
});

test("fits 1280×720 without horizontal scrolling and declares French", async ({ page }) => {
  await seedStorage(page);
  await page.goto("/");

  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expectNoHorizontalScroll(page, "S1");

  await page.getByRole("tab", { name: /^Offre/ }).click();
  await expect(page.getByRole("heading", { name: "Analyser une nouvelle offre" })).toBeVisible();
  await expectNoHorizontalScroll(page, "S2");
});
