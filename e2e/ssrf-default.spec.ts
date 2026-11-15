import { expect, test, type Page } from "@playwright/test";

import { openOfferTab, seedStorage, submitUrl } from "./helpers";
import { urls } from "./ports";

const PRIVATE_NETWORK_MESSAGE =
  "Cette adresse mène à un réseau local ou privé. Vous pouvez coller le texte de l'offre ci-dessous.";

test.describe.configure({ timeout: 120_000 });

async function expectRefused(page: Page, url: string): Promise<void> {
  await submitUrl(page, url);

  const alert = page.getByRole("alert").filter({ hasText: "Adresse non autorisée" });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText(PRIVATE_NETWORK_MESSAGE);
  await expect(page.getByLabel("Lien de l'offre")).toHaveValue(url);
  await expect(page.getByLabel("Texte de l'offre")).toBeFocused();
}

test.beforeEach(async ({ request }) => {
  await expect
    .poll(
      async () => {
        try {
          return (await request.get(`${urls.agentB}/health`)).ok();
        } catch {
          return false;
        }
      },
      { timeout: 30_000 },
    )
    .toBeTruthy();
});

test("refuses a loopback fixture URL when the localhost option is off", async ({ page }) => {
  await seedStorage(page);
  await page.goto("/");
  await openOfferTab(page);

  await expectRefused(page, `${urls.fixtures}/offers/offre-lumen.html`);
});

test("refuses a link-local address when the localhost option is off", async ({ page }) => {
  await seedStorage(page);
  await page.goto("/");
  await openOfferTab(page);

  await expectRefused(page, "http://169.254.169.254/");
});