import type { Page } from "@playwright/test";

import cvFull from "../contracts/fixtures/cv-full.json";
import { PERSISTENCE_KEY } from "../src/state/persistence";

/**
 * Seeds the persisted envelope once. The guard matters for the reload tests:
 * `addInitScript` runs on every navigation, and must not wipe the offer or CV
 * that the application just saved (FR12, FR19).
 */
export async function seedStorage(page: Page): Promise<void> {
  await page.addInitScript(
    ({ key, envelope }) => {
      if (window.localStorage.getItem(key) === null) {
        window.localStorage.setItem(key, JSON.stringify(envelope));
      }
    },
    { key: PERSISTENCE_KEY, envelope: { schemaVersion: 1, cv: cvFull, offer: null } },
  );
}

export async function openOfferTab(page: Page): Promise<void> {
  await page.getByRole("tab", { name: /^Offre/ }).click();
}

export async function submitUrl(page: Page, url: string): Promise<void> {
  await page.getByLabel("Lien de l'offre").fill(url);
  await page.getByRole("button", { name: "Analyser l'offre" }).click();
}
