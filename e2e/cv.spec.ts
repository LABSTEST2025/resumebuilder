import { expect, test, type Page } from "@playwright/test";

/** `localStorage` envelope from architecture §4.1. */
const PERSISTENCE_KEY = "atelier-cv/v1";

const CORRUPT_TITLE = "Données réinitialisées";
const CORRUPT_TEXT =
  "Les données enregistrées dans ce navigateur étaient illisibles : l'application repart d'un CV vide et sans offre.";

function section(page: Page, name: string) {
  return page.getByRole("region", { name });
}

function preview(page: Page) {
  return page.getByRole("region", { name: "Aperçu A4" });
}

/** The first A4 sheet; the preview repeats the document once per page. */
function firstSheet(page: Page) {
  return preview(page)
    .locator('article[aria-label^="Aperçu de la page"]')
    .first();
}

test("edits every CV section and keeps the content after a reload", async ({ page }) => {
  // Each Playwright test gets a fresh context: localStorage starts empty here.
  await page.goto("/");

  const identity = section(page, "Identité");
  await expect(identity).toBeVisible();
  await identity.getByLabel("Nom complet").fill("Camille Martin");
  await identity.getByLabel("Titre").fill("Développeuse full-stack");
  await identity.getByLabel("Email").fill("camille.martin@example.com");
  await identity.getByLabel("Téléphone").fill("06 12 34 56 78");
  await identity.getByLabel("Ville").fill("Lyon");

  await identity.getByRole("button", { name: "Ajouter un lien" }).click();
  await identity.getByLabel("Libellé").fill("GitHub");
  await identity.getByLabel("Adresse").fill("https://github.com/camille-martin");

  const profile = section(page, "Profil");
  await profile.getByLabel("Résumé / accroche").fill("Profil de développeuse full-stack.");

  const experiences = section(page, "Expériences");
  await experiences.getByRole("button", { name: "Ajouter une expérience" }).click();
  await experiences.getByLabel("Poste").fill("Développeuse full-stack");
  await experiences.getByLabel("Entreprise").fill("Lumen Santé");
  await experiences.getByLabel("Lieu").fill("Lyon");
  const experienceStart = experiences.getByRole("group", { name: "Début" });
  await experienceStart.getByLabel("Mois").selectOption("03");
  await experienceStart.getByLabel("Année").selectOption("2021");
  await experiences.getByRole("checkbox", { name: "En cours" }).check();
  await expect(experiences.getByRole("group", { name: "Fin" })).toHaveCount(0);
  await experiences.getByLabel("Description").fill("API FastAPI.\nFront React.");

  const educations = section(page, "Formations");
  await educations.getByRole("button", { name: "Ajouter une formation" }).click();
  await educations.getByLabel("Diplôme").fill("Diplôme d'ingénieur informatique");
  await educations.getByLabel("Établissement").fill("INSA Lyon");
  const educationStart = educations.getByRole("group", { name: "Début" });
  await educationStart.getByLabel("Mois").selectOption("09");
  await educationStart.getByLabel("Année").selectOption("2012");
  const educationEnd = educations.getByRole("group", { name: "Fin" });
  await educationEnd.getByLabel("Mois").selectOption("06");
  await educationEnd.getByLabel("Année").selectOption("2017");
  await educations.getByLabel("Mention").fill("Bien");

  const skills = section(page, "Compétences");
  await skills.getByRole("button", { name: "Ajouter une catégorie" }).click();
  await skills.getByLabel("Catégorie (facultatif)").fill("Langages");
  await skills.getByLabel("Compétences").fill("TypeScript\nPython");

  const languages = section(page, "Langues");
  await languages.getByRole("button", { name: "Ajouter une langue" }).click();
  await languages.getByRole("textbox", { name: "Langue", exact: true }).fill("Français");
  await languages.getByRole("combobox", { name: "Niveau", exact: true }).selectOption("native");

  const projects = section(page, "Projets");
  await projects.getByRole("button", { name: "Ajouter un projet" }).click();
  await projects.getByLabel("Nom", { exact: true }).fill("Atelier CV");
  await projects.getByLabel("Lien (facultatif)").fill("https://github.com/camille-martin/atelier-cv");
  await projects.getByLabel("Description").fill("Application locale de rédaction de CV.");

  await page.reload();

  await expect(
    section(page, "Identité").getByRole("textbox", { name: "Nom complet", exact: true }),
  ).toHaveValue("Camille Martin");
  await expect(
    section(page, "Identité").getByRole("textbox", { name: "Titre", exact: true }),
  ).toHaveValue("Développeuse full-stack");
  await expect(
    section(page, "Profil").getByRole("textbox", { name: "Résumé / accroche", exact: true }),
  ).toHaveValue("Profil de développeuse full-stack.");
  await expect(
    section(page, "Expériences").getByRole("textbox", { name: "Poste", exact: true }),
  ).toHaveValue("Développeuse full-stack");
  await expect(section(page, "Expériences").getByRole("checkbox", { name: "En cours" })).toBeChecked();
  await expect(
    section(page, "Formations").getByRole("textbox", { name: "Diplôme", exact: true }),
  ).toHaveValue("Diplôme d'ingénieur informatique");
  await expect(
    section(page, "Compétences").getByRole("textbox", {
      name: "Catégorie (facultatif)",
      exact: true,
    }),
  ).toHaveValue("Langages");
  await expect(
    section(page, "Langues").getByRole("combobox", { name: "Niveau", exact: true }),
  ).toHaveValue("native");
  await expect(
    section(page, "Projets").getByRole("textbox", { name: "Nom", exact: true }),
  ).toHaveValue("Atelier CV");
});

test("adds, reorders and removes an entry without navigating", async ({ page }) => {
  // Fresh context: empty localStorage (first run).
  const navigations: string[] = [];
  page.on("framenavigated", (frame) => {
    if (frame === page.mainFrame()) {
      navigations.push(frame.url());
    }
  });

  await page.goto("/");
  const experiences = section(page, "Expériences");
  await expect(experiences).toBeVisible();
  await page.waitForLoadState("networkidle");
  // Hydration performs a same-document history update, reported by
  // framenavigated; record the settled count before interacting.
  const navigationsAfterLoad = navigations.length;
  await experiences.getByRole("button", { name: "Ajouter une expérience" }).click();
  await experiences.getByLabel("Poste").fill("Première");
  // CA3: the preview follows the editor without a reload or navigation.
  await expect(preview(page).getByRole("heading", { name: "Expériences" })).toBeVisible();
  await expect(firstSheet(page).getByText("Première", { exact: true })).toBeVisible();

  await experiences.getByRole("button", { name: "Ajouter une expérience" }).click();
  // A blank entry is not part of the CV: the preview still shows only "Première".
  await expect(firstSheet(page).locator(".cv-entry")).toHaveCount(1);
  await experiences.getByLabel("Poste").nth(1).fill("Seconde");
  await expect(experiences.getByLabel("Poste").nth(0)).toHaveValue("Première");
  await expect(experiences.getByLabel("Poste").nth(1)).toHaveValue("Seconde");
  await expect(firstSheet(page).locator(".cv-entry strong")).toHaveText(["Première", "Seconde"]);

  await experiences.getByRole("button", { name: "Monter : Seconde" }).click();
  await expect(experiences.getByLabel("Poste").nth(0)).toHaveValue("Seconde");
  await expect(experiences.getByLabel("Poste").nth(1)).toHaveValue("Première");
  await expect(firstSheet(page).locator(".cv-entry strong")).toHaveText(["Seconde", "Première"]);

  await experiences.getByRole("button", { name: "Supprimer : Seconde" }).click();
  await expect(experiences.getByText("Supprimer cette entrée ?")).toBeVisible();
  await experiences.getByRole("button", { name: "Supprimer définitivement" }).click();

  await expect(experiences.getByLabel("Poste")).toHaveCount(1);
  await expect(experiences.getByLabel("Poste").first()).toHaveValue("Première");
  await expect(firstSheet(page).locator(".cv-entry strong")).toHaveText(["Première"]);

  // CA3: every section without content stays out of the preview.
  for (const title of ["Profil", "Formations", "Compétences", "Langues", "Projets"]) {
    await expect(preview(page).getByRole("heading", { name: title })).toHaveCount(0);
  }
  expect(navigations).toHaveLength(navigationsAfterLoad);
});

test("shows the corrupt-data banner and starts from an empty CV (NFR13)", async ({ page }) => {
  await page.addInitScript(
    (key) => window.localStorage.setItem(key, "{ this is not valid json"),
    PERSISTENCE_KEY,
  );
  await page.goto("/");

  await expect(page.getByText(CORRUPT_TITLE)).toBeVisible();
  await expect(page.getByText(CORRUPT_TEXT)).toBeVisible();

  const identity = section(page, "Identité");
  await expect(identity.getByLabel("Nom complet")).toHaveValue("");
  await expect(identity.getByLabel("Titre")).toHaveValue("");
  await expect(section(page, "Expériences").getByLabel("Poste")).toHaveCount(0);
});

test("updates the preview on input and logs the NFR1 indicative timing", async ({ page }) => {
  await page.goto("/");
  const previewRegion = preview(page);
  await expect(
    previewRegion.getByText(
      "Votre CV apparaîtra ici au fil de la saisie. Commencez par votre nom et votre titre.",
      { exact: true },
    ),
  ).toBeVisible();

  const marker = "Résumé mesuré pour la réactivité NFR1.";
  // NFR1 (architecture §7.7): measure the browser time between an input event
  // and the preview DOM mutation. Indicative only: the duration is logged, never
  // asserted, so a slow shared machine cannot fail make check-final.
  const duration = await page.evaluate((text) => {
    const field = document.querySelector<HTMLTextAreaElement>(
      'section[aria-label="Éditeur du CV"] textarea',
    );
    const target = document.querySelector<HTMLElement>('section[aria-label="Aperçu A4"]');
    if (field === null || target === null) {
      return null;
    }

    return new Promise<number | null>((resolve) => {
      const start = performance.now();
      let settled = false;
      let timer: ReturnType<typeof setTimeout> | null = null;
      let observer: MutationObserver | null = null;

      const finish = (value: number | null) => {
        if (settled) {
          return;
        }
        settled = true;
        observer?.disconnect();
        if (timer !== null) {
          clearTimeout(timer);
        }
        resolve(value);
      };

      observer = new MutationObserver(() => {
        if ((target.textContent ?? "").includes(text)) {
          finish(performance.now() - start);
        }
      });
      observer.observe(target, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      timer = setTimeout(() => finish(null), 3_000);

      const setter = Object.getOwnPropertyDescriptor(
        HTMLTextAreaElement.prototype,
        "value",
      )?.set;
      if (setter === undefined) {
        finish(null);
        return;
      }
      setter.call(field, text);
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
  }, marker);

  await expect(previewRegion.getByText(marker, { exact: true }).first()).toBeVisible();
  await expect(previewRegion.getByRole("heading", { name: "Profil" })).toBeVisible();

  if (duration === null) {
    console.log("NFR1 indicatif : aucune mutation de l'aperçu observée en 3 s.");
  } else {
    console.log(`NFR1 indicatif : aperçu mis à jour en ${duration.toFixed(1)} ms.`);
  }
});
