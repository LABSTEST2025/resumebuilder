import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { expect, test, type Page } from "@playwright/test";

import cvEmptyJson from "../contracts/fixtures/cv-empty.json";
import cvFullJson from "../contracts/fixtures/cv-full.json";
import expectations from "../contracts/fixtures/expectations.json";
import offerDemo from "../contracts/fixtures/offer-demo.json";
import { urls } from "./ports";

/** `localStorage` envelope from architecture §4.1 (shared by every e2e spec). */
const PERSISTENCE_KEY = "atelier-cv/v1";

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

interface PdfPageText {
  width: number;
  height: number;
  text: string;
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
  cv: unknown,
  offer: ActiveOfferFixture | null = null,
): Promise<void> {
  await page.addInitScript(
    ({ key, envelope }) => {
      window.localStorage.setItem(key, JSON.stringify(envelope));
    },
    { key: PERSISTENCE_KEY, envelope: { schemaVersion: 1, cv, offer } },
  );
}

/** A CV long enough for at least two A4 pages, with one witness bullet per entry. */
function longCv() {
  const experiences = Array.from({ length: 12 }, (_, index) => ({
    id: `long-experience-${index}`,
    position: `Poste de contrôle ${index + 1}`,
    company: `Entreprise ${index + 1}`,
    location: "Lyon",
    start: { month: "01", year: String(2010 + index) },
    end: { month: "12", year: String(2011 + index) },
    current: false,
    description: `TEMOIN-${String(index + 1).padStart(2, "0")} ligne témoin entière.\nDeuxième puce de contrôle ${index + 1}.`,
  }));

  return { ...cvFullJson, experiences };
}

/** Extracts per-page text with pdfjs-dist (CA4: prove the file is a real A4 PDF). */
async function readPdf(path: string): Promise<{ pages: PdfPageText[] }> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(
    join(process.cwd(), "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"),
  ).href;

  const data = new Uint8Array(readFileSync(path));
  const document = await pdfjs.getDocument({ data }).promise;
  const pages: PdfPageText[] = [];

  for (let index = 1; index <= document.numPages; index += 1) {
    const pdfPage = await document.getPage(index);
    const viewport = pdfPage.getViewport({ scale: 1 });
    const content = await pdfPage.getTextContent();
    const lines = new Map<number, string[]>();

    for (const item of content.items) {
      const textItem = item as unknown as { str?: string; transform?: number[] };
      if (typeof textItem.str !== "string" || textItem.transform === undefined) {
        continue;
      }
      const y = Math.round((textItem.transform[5] ?? 0) * 100) / 100;
      const parts = lines.get(y) ?? [];
      parts.push(textItem.str);
      lines.set(y, parts);
    }

    const text = [...lines.entries()]
      .sort(([left], [right]) => right - left)
      .map(([, parts]) => parts.join(" ").replace(/\s+/g, " ").trim())
      .join("\n")
      // A word wrapped at an existing hyphen ("camille-" / "martin") is one
      // word in the original field; rejoin it before whitespace normalisation.
      .replace(/-\n/g, "-")
      .replace(/\s+/g, " ")
      .trim();

    pages.push({ width: viewport.width, height: viewport.height, text });
  }

  await document.destroy();
  return { pages };
}

/**
 * Each preview sheet clips the document to the slice `paginate` gave it, so no
 * block may cross the bottom edge of that clip (UX §4.1.3 "jamais de ligne
 * coupée"). Blocks wholly above or below the clip belong to another page.
 */
async function expectNoBlockCrossesSheetClip(page: Page): Promise<void> {
  const sheets = page.locator('article[aria-label^="Aperçu de la page"]');
  const count = await sheets.count();

  for (let index = 0; index < count; index += 1) {
    const result = await sheets.nth(index).evaluate((article) => {
      const clip = article.querySelector<HTMLElement>("[data-preview-clip]");
      if (clip === null) {
        return { ok: false, offenders: ["missing clip wrapper"] };
      }

      const clipRect = clip.getBoundingClientRect();
      const offenders: string[] = [];
      for (const block of article.querySelectorAll<HTMLElement>("[data-block]")) {
        const rect = block.getBoundingClientRect();
        if (rect.bottom <= clipRect.top + 0.5) {
          continue;
        }
        if (rect.top >= clipRect.bottom - 0.5) {
          continue;
        }
        if (rect.bottom > clipRect.bottom + 0.5) {
          offenders.push((block.textContent ?? "").slice(0, 80));
        }
      }
      return { ok: offenders.length === 0, offenders };
    });

    expect(
      result.ok,
      `sheet ${index + 1} cuts a block: ${result.offenders.join(" | ")}`,
    ).toBe(true);
  }
}

async function downloadPdf(page: Page): Promise<string> {
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter en PDF" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("CV-Camille-Martin.pdf");

  const path = await download.path();
  if (path === null) {
    throw new Error("Playwright did not keep the downloaded PDF");
  }
  return path;
}

test("exports an A4 PDF with every entered field and no empty section", async ({ page }) => {
  const cv = { ...cvFullJson, projects: [] };
  await seedStorage(page, cv);
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Aperçu A4" })).toBeVisible();
  await expect(page.getByText(/^Page 1 sur \d+$/)).toBeVisible();

  const { pages } = await readPdf(await downloadPdf(page));
  expect(pages.length).toBeGreaterThanOrEqual(1);

  for (const pdfPage of pages) {
    expect(Math.abs(pdfPage.width - 595)).toBeLessThan(2);
    expect(Math.abs(pdfPage.height - 842)).toBeLessThan(2);
  }

  const text = pages
    .map((pdfPage) => pdfPage.text)
    .join("\n")
    .replace(/\s+/g, " ")
    .trim();
  const expected = [
    cv.personal.fullName,
    cv.personal.title,
    cv.personal.email,
    cv.personal.phone,
    cv.personal.city,
    "LinkedIn : www.linkedin.com/in/camille-martin",
    "GitHub : github.com/camille-martin",
    cv.summary,
    "Développeuse full-stack",
    "Lumen Santé, Lyon",
    "03/2021 – en cours",
    "Développement de la plateforme de téléconsultation en React et TypeScript.",
    "Développeuse back-end",
    "Atelier Numérique, Grenoble",
    "09/2017 – 02/2021",
    "Diplôme d'ingénieur informatique",
    "INSA Lyon",
    "09/2012 – 06/2017",
    "Mention : Mention bien",
    "Langages : TypeScript, Python, SQL",
    "Front-end : React, Next.js, Tailwind CSS",
    "Français (langue maternelle), Anglais (C1)",
  ];

  for (const field of expected) {
    expect(text).toContain(field.replace(/\s+/g, " "));
  }

  // The Projects section is empty: neither its heading nor its only entry appears.
  expect(text).not.toContain("Projets");
  expect(text).not.toContain("Atelier CV –");
});

test("paginates a long CV without cutting a witness line", async ({ page }) => {
  await seedStorage(page, longCv());
  await page.goto("/");

  const caption = page.getByText(/^Page 1 sur \d+$/);
  const sheets = page.locator('article[aria-label^="Aperçu de la page"]');
  await expect(caption).toBeVisible();

  // Web fonts change line heights, so the first measurement can be replaced by
  // a later one: wait for the caption and the rendered sheets to agree.
  await expect
    .poll(async () => {
      const text = await caption.textContent();
      const count = Number(text?.match(/sur (\d+)/)?.[1] ?? "0");
      return count >= 2 && count === (await sheets.count());
    })
    .toBe(true);

  const firstCaption = await caption.textContent();
  const pageCount = Number(firstCaption?.match(/sur (\d+)/)?.[1] ?? "0");
  expect(pageCount).toBeGreaterThanOrEqual(2);

  await expectNoBlockCrossesSheetClip(page);

  const { pages } = await readPdf(await downloadPdf(page));
  expect(pages.length).toBeGreaterThanOrEqual(2);

  for (let index = 1; index <= 12; index += 1) {
    const witness = `TEMOIN-${String(index).padStart(2, "0")} ligne témoin entière.`;
    const holders = pages.filter((pdfPage) => pdfPage.text.includes(witness));

    expect(holders, `witness ${witness} must be complete on exactly one page`).toHaveLength(1);
  }
});

test("shows the page count and updates the preview without reloading", async ({
  page,
  request,
}) => {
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

  await seedStorage(page, { ...cvFullJson, summary: "Ancien résumé." }, demoOffer());
  await page.goto("/");

  const preview = page.getByRole("region", { name: "Aperçu A4" });
  await expect(preview.getByText("Ancien résumé.")).toBeVisible();
  await expect(preview.getByText(/^Page 1 sur \d+$/)).toBeVisible();
  await page.evaluate(() => {
    document.documentElement.dataset.pdfNoReload = "1";
  });

  await page
    .getByPlaceholder("Demandez une comparaison ou une reformulation…")
    .fill("Proposer une accroche adaptée");
  await page.getByRole("button", { name: "Envoyer" }).click();

  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: "Proposition de modification" }) });
  await expect(card).toHaveCount(1);
  await expect(preview.getByText(EXPECTED_SUMMARY)).toHaveCount(0);
  await card.getByRole("button", { name: /^Accepter la proposition/ }).click();

  await expect(preview.getByText(EXPECTED_SUMMARY)).toBeVisible();
  await expect(preview.getByText(/^Page 1 sur \d+$/)).toBeVisible();
  await expect(preview.locator(".cv-highlight")).toHaveCount(1);
  await expect(preview.locator(".cv-highlight")).toHaveCount(0, { timeout: 5000 });
  expect(await page.evaluate(() => document.documentElement.dataset.pdfNoReload)).toBe("1");
});

test("disables the export on an empty CV (UX §4.1.4)", async ({ page }) => {
  await seedStorage(page, cvEmptyJson);
  await page.goto("/");

  await expect(page.getByText("Le CV est vide : rien à exporter.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Exporter en PDF" })).toBeDisabled();
});
