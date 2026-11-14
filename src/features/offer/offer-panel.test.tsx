import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import cvFullJson from "../../../contracts/fixtures/cv-full.json";
import expectations from "../../../contracts/fixtures/expectations.json";
import offerDemo from "../../../contracts/fixtures/offer-demo.json";
import { Cv } from "../../domain/cv/schema";
import { INVALID_URL_MESSAGE, textTooLongMessage } from "../../domain/offer/messages";
import {
  ActiveOffer,
  OFFER_ERROR_CODES,
  type OfferErrorCode,
} from "../../domain/offer/schema";
import { AppStoreProvider } from "../../state/hooks";
import { PERSISTENCE_KEY, type StorageLike } from "../../state/persistence";
import { createAppStore } from "../../state/store";
import { OfferPanel } from "./offer-panel";
import {
  ACTIVE_OFFER_TITLE,
  ANALYZING_STATUS,
  ANALYZE_NEW_OFFER_TITLE,
  EMPTY_OFFER_TEXT,
  NOTHING_IDENTIFIED,
  NOT_SPECIFIED,
  OFFER_CONTENT_SUMMARY,
  PASTED_TEXT_SOURCE,
  PASTE_LABEL,
  PASTE_TOGGLE,
  TRUNCATED_TITLE,
} from "./texts";

interface MemoryStorage extends StorageLike {
  readonly values: Map<string, string>;
}

function memoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };
}

function demoOffer(overrides: Partial<ActiveOffer> = {}): ActiveOffer {
  return ActiveOffer.parse({
    id: "00000000-0000-4000-8000-000000000001",
    source: { kind: "url", url: offerDemo.url },
    analyzedAt: "2026-11-13T09:42:00Z",
    content: offerDemo.text,
    truncated: false,
    cvWasEmpty: false,
    keyPoints: expectations.offerDemo,
    ...overrides,
  });
}

function renderPanel(offer: ActiveOffer | null = null, cv: Cv = Cv.parse(cvFullJson)) {
  const store = createAppStore(
    memoryStorage({
      [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv, offer }),
    }),
  );
  return {
    store,
    ...render(
      <AppStoreProvider store={store}>
        <OfferPanel />
      </AppStoreProvider>,
    ),
  };
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function stubFetchResponse(status: number, body: unknown) {
  const fetchMock = vi.fn().mockResolvedValue(jsonResponse(status, body));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

function submitUrl(url = "https://emploi.exemple.fr/offres/4821"): HTMLInputElement {
  const input = screen.getByLabelText<HTMLInputElement>("Lien de l'offre");
  fireEvent.change(input, { target: { value: url } });
  fireEvent.click(screen.getByRole("button", { name: "Analyser l'offre" }));
  return input;
}

function openPaste(text = ""): HTMLTextAreaElement {
  fireEvent.click(screen.getByRole("button", { name: PASTE_TOGGLE }));
  const textarea = screen.getByLabelText<HTMLTextAreaElement>(PASTE_LABEL);
  if (text !== "") {
    fireEvent.change(textarea, { target: { value: text } });
  }
  return textarea;
}

/**
 * UX §6.3 strings. `invalid_request` and `text_empty` deliberately use the
 * generic analysis failure: the interface prevents them and no technical code
 * may reach the user.
 */
const UX_MESSAGES: Record<OfferErrorCode, { title: string; nextStep: string }> = {
  invalid_request: {
    title: "L'analyse a échoué",
    nextStep:
      "Le modèle n'a pas répondu. L'offre active n'a pas changé. Réessayez dans un instant.",
  },
  url_scheme_not_allowed: {
    title: "Adresse non autorisée",
    nextStep:
      "Seules les adresses http:// et https:// sont acceptées. Vous pouvez coller le texte de l'offre ci-dessous.",
  },
  url_host_not_allowed: {
    title: "Adresse non autorisée",
    nextStep:
      "Cette adresse mène à un réseau local ou privé. Vous pouvez coller le texte de l'offre ci-dessous.",
  },
  fetch_unreachable: {
    title: "Site injoignable",
    nextStep: "Vérifiez l'adresse ou collez le texte de l'offre ci-dessous.",
  },
  fetch_timeout: {
    title: "Délai dépassé",
    nextStep:
      "La page n'a pas répondu en 20 secondes. Réessayez ou collez le texte de l'offre ci-dessous.",
  },
  fetch_too_large: {
    title: "Page trop volumineuse",
    nextStep:
      "La page dépasse la taille autorisée (5 Mo) ou redirige trop de fois. Collez le texte de l'offre ci-dessous.",
  },
  fetch_empty: {
    title: "Contenu introuvable",
    nextStep:
      "La page est vide, demande une connexion ou bloque les robots. Collez le texte de l'offre ci-dessous.",
  },
  text_empty: {
    title: "L'analyse a échoué",
    nextStep:
      "Le modèle n'a pas répondu. L'offre active n'a pas changé. Réessayez dans un instant.",
  },
  text_too_long: {
    title: "Texte trop long",
    nextStep: "Le texte dépasse 50 000 caractères (7). Raccourcissez-le avant l'analyse.",
  },
  model_not_configured: {
    title: "Modèle non configuré",
    nextStep: "Définissez OPENROUTER_API_KEY dans le fichier .env, puis relancez l'application.",
  },
  model_unreachable: {
    title: "L'analyse a échoué",
    nextStep:
      "Le modèle n'a pas répondu. L'offre active n'a pas changé. Réessayez dans un instant.",
  },
  model_invalid_response: {
    title: "L'analyse a échoué",
    nextStep:
      "La réponse du modèle est inexploitable. L'offre active n'a pas changé. Réessayez.",
  },
  agent_unreachable: {
    title: "Assistant injoignable",
    nextStep:
      "Vérifiez que l'application a été lancée avec npm run dev, puis réessayez.",
  },
};

/** Codes for which UX J6.1 opens the paste area and focuses it. */
const PASTE_ERRORS: ReadonlySet<OfferErrorCode> = new Set<OfferErrorCode>([
  "url_scheme_not_allowed",
  "url_host_not_allowed",
  "fetch_unreachable",
  "fetch_timeout",
  "fetch_too_large",
  "fetch_empty",
  "text_empty",
]);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("OfferPanel — empty state and URL form", () => {
  it("shows the empty state and the URL form", () => {
    renderPanel(null);

    expect(screen.getByRole("heading", { level: 2, name: "Analyser une offre" })).toBeVisible();
    expect(screen.getByLabelText("Lien de l'offre")).toBeVisible();
    expect(screen.getByRole("button", { name: "Analyser l'offre" })).toBeEnabled();
    expect(screen.getByText(EMPTY_OFFER_TEXT)).toBeVisible();
    expect(screen.queryByRole("heading", { name: ANALYZE_NEW_OFFER_TITLE })).toBeNull();
  });

  it("rejects an incomplete URL inline without calling the server", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    renderPanel(null);

    const input = submitUrl("emploi.exemple.fr/offres/4821");

    expect(screen.getByText(INVALID_URL_MESSAGE)).toBeVisible();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("clears the inline message as soon as the URL becomes valid again", () => {
    renderPanel(null);
    const input = submitUrl("pas-une-url");

    expect(screen.getByText(INVALID_URL_MESSAGE)).toBeVisible();

    fireEvent.change(input, { target: { value: "https://emploi.exemple.fr/offres/1" } });

    expect(screen.queryByText(INVALID_URL_MESSAGE)).toBeNull();
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("shows S2.loading, locks the actions and focuses the active offer on success", async () => {
    let resolveFetch: ((response: Response) => void) | undefined;
    const pending = new Promise<Response>((resolve) => {
      resolveFetch = resolve;
    });
    const fetchMock = vi.fn().mockReturnValue(pending);
    vi.stubGlobal("fetch", fetchMock);

    renderPanel(null);
    submitUrl();

    expect(await screen.findByRole("button", { name: "Analyse en cours…" })).toBeDisabled();
    expect(screen.getByLabelText("Lien de l'offre")).toHaveAttribute("readonly");
    expect(screen.getByText(ANALYZING_STATUS)).toBeVisible();

    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      source: { kind: string; url: string };
      cv: { personal: { fullName: string } };
    };
    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/offer/analyze");
    expect(body.source).toEqual({
      kind: "url",
      url: "https://emploi.exemple.fr/offres/4821",
    });
    expect(body.cv).toEqual(Cv.parse(cvFullJson));

    await act(async () => {
      resolveFetch?.(jsonResponse(200, { offer: demoOffer() }));
      await pending;
    });

    expect(
      await screen.findByRole("heading", { level: 3, name: expectations.offerDemo.jobTitle }),
    ).toBeVisible();
    await waitFor(() => {
      expect(screen.getByRole("heading", { level: 2, name: ACTIVE_OFFER_TITLE })).toHaveFocus();
    });
  });
});

describe("OfferPanel — error states", () => {
  for (const code of OFFER_ERROR_CODES) {
    if (code === "text_too_long") {
      continue;
    }

    it(`maps ${code} to its UX §6.3 message`, async () => {
      stubFetchResponse(422, { error: { code } });
      renderPanel(null);

      submitUrl();

      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(UX_MESSAGES[code].title);
      expect(alert).toHaveTextContent(UX_MESSAGES[code].nextStep);
      expect(alert).not.toHaveTextContent(code);

      if (PASTE_ERRORS.has(code)) {
        await waitFor(() => {
          expect(screen.getByLabelText(PASTE_LABEL)).toHaveFocus();
        });
      } else {
        expect(screen.queryByLabelText(PASTE_LABEL)).toBeNull();
      }
    });
  }

  it("shows text_too_long inline under the paste area, never as a banner", async () => {
    stubFetchResponse(400, { error: { code: "text_too_long" } });
    renderPanel(null);

    const textarea = openPaste("Bonjour");
    fireEvent.click(screen.getByRole("button", { name: "Analyser le texte" }));

    expect(await screen.findByText(textTooLongMessage(7))).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() => {
      expect(textarea).toHaveFocus();
    });
  });

  it("keeps the previous active offer and the URL on a model failure", async () => {
    stubFetchResponse(502, { error: { code: "model_unreachable" } });
    renderPanel(demoOffer());

    expect(
      await screen.findByRole("heading", { level: 3, name: expectations.offerDemo.jobTitle }),
    ).toBeVisible();
    const input = submitUrl("https://jobs.exemple.com/annonce/77");

    expect(await screen.findByRole("alert")).toHaveTextContent("L'analyse a échoué");
    expect(
      screen.getByRole("heading", { level: 3, name: expectations.offerDemo.jobTitle }),
    ).toBeVisible();
    expect(input).toHaveValue("https://jobs.exemple.com/annonce/77");
    expect(screen.queryByLabelText(PASTE_LABEL)).toBeNull();
  });
});

describe("OfferPanel — paste area", () => {
  it("opens on demand, moves the focus and counts characters", () => {
    renderPanel(null);

    const textarea = openPaste("abc");

    expect(textarea).toHaveFocus();
    expect(screen.getByText("3 / 50 000 caractères")).toBeVisible();
    expect(screen.getByRole("button", { name: "Analyser le texte" })).toBeEnabled();
  });

  it("disables the text analysis while the textarea is blank", () => {
    renderPanel(null);
    openPaste("   \n  ");

    expect(screen.getByRole("button", { name: "Analyser le texte" })).toBeDisabled();
  });

  it("refuses more than 50 000 characters with the UX §6.3 inline message", () => {
    renderPanel(null);
    const textarea = openPaste("a".repeat(50_001));

    expect(screen.getByText("50 001 / 50 000 caractères")).toBeVisible();
    expect(screen.getByText(textTooLongMessage(50_001))).toBeVisible();
    expect(screen.getByRole("button", { name: "Analyser le texte" })).toBeDisabled();
    expect(textarea).toHaveAttribute("aria-invalid", "true");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("announces the counter only when it crosses 45 000 and 50 000", () => {
    renderPanel(null);
    openPaste("abc");

    expect(screen.getByText("3 / 50 000 caractères")).not.toHaveAttribute("aria-live");

    const textarea = screen.getByLabelText(PASTE_LABEL);
    fireEvent.change(textarea, { target: { value: "a".repeat(45_000) } });

    expect(screen.getByText("45 000 / 50 000 caractères")).toHaveAttribute(
      "aria-live",
      "polite",
    );
  });

  it("analyses pasted text through the same endpoint and shows the pasted source", async () => {
    const fetchMock = stubFetchResponse(200, {
      offer: demoOffer({ source: { kind: "text" } }),
    });
    renderPanel(null);

    const textarea = openPaste("Une offre collée");
    fireEvent.click(screen.getByRole("button", { name: "Analyser le texte" }));

    expect(await screen.findByText(PASTED_TEXT_SOURCE)).toBeVisible();
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as {
      source: { kind: string; text: string };
    };
    expect(body.source).toEqual({ kind: "text", text: "Une offre collée" });
    expect(textarea).not.toBeInTheDocument();
  });
});

describe("OfferPanel — active offer", () => {
  it("does not steal the focus when a persisted offer is restored", async () => {
    renderPanel(demoOffer());

    await screen.findByRole("region", { name: ACTIVE_OFFER_TITLE });
    expect(screen.getByRole("heading", { level: 2, name: ACTIVE_OFFER_TITLE })).not.toHaveFocus();
  });

  it("renders every key point block and the source link", async () => {
    renderPanel(demoOffer());

    const active = await screen.findByRole("region", { name: ACTIVE_OFFER_TITLE });
    expect(
      screen.getByRole("heading", { level: 2, name: ANALYZE_NEW_OFFER_TITLE }),
    ).toBeVisible();
    expect(
      within(active).getByRole("heading", {
        level: 3,
        name: expectations.offerDemo.jobTitle,
      }),
    ).toBeVisible();
    expect(within(active).getByText(expectations.offerDemo.company)).toBeVisible();
    expect(within(active).getByText(expectations.offerDemo.location)).toBeVisible();
    expect(within(active).getByText(expectations.offerDemo.contractType)).toBeVisible();

    for (const item of [
      ...expectations.offerDemo.missions,
      ...expectations.offerDemo.requiredSkills,
      ...expectations.offerDemo.preferredSkills,
      ...expectations.offerDemo.keywords,
      ...expectations.offerDemo.cvHighlights,
    ]) {
      expect(within(active).getAllByText(item, { exact: true }).length).toBeGreaterThan(0);
    }

    const source = within(active).getByRole("link", {
      name: "Ouvrir l'offre d'origine sur emploi.exemple.fr (nouvel onglet)",
    });
    expect(source).toHaveAttribute("href", offerDemo.url);
    expect(source).toHaveAttribute("target", "_blank");
    expect(source).toHaveAttribute("rel", "noopener noreferrer");
    expect(source).toHaveAttribute("title", offerDemo.url);
    expect(within(active).getByText(/Analysée le \d{2}\/\d{2}\/\d{4} à \d{2}:\d{2}/)).toBeVisible();
  });

  it("renders missing values, empty lists and the empty-CV hint", async () => {
    const offer = demoOffer({
      source: { kind: "text" },
      cvWasEmpty: true,
      keyPoints: {
        jobTitle: null,
        company: null,
        location: null,
        contractType: null,
        missions: [],
        requiredSkills: [],
        preferredSkills: [],
        keywords: [],
        cvHighlights: [],
      },
    });
    renderPanel(offer);

    const active = await screen.findByRole("region", { name: ACTIVE_OFFER_TITLE });
    expect(within(active).getAllByText(NOT_SPECIFIED)).toHaveLength(4);
    expect(within(active).getAllByText(NOTHING_IDENTIFIED)).toHaveLength(4);
    expect(within(active).getByText("Complétez votre CV pour obtenir des suggestions")).toBeVisible();
    expect(within(active).getByText(PASTED_TEXT_SOURCE)).toBeVisible();
    expect(within(active).queryByRole("link")).toBeNull();
  });

  it("banners a truncated fetched offer", async () => {
    renderPanel(demoOffer({ truncated: true }));

    expect(await screen.findByText(TRUNCATED_TITLE)).toBeVisible();
    expect(
      screen.getByText("Seuls les 50 000 premiers caractères ont été analysés."),
    ).toBeVisible();
  });

  it("shows the offer content as plain text, never as HTML", async () => {
    const content = '<strong>offre</strong>\n<script>alert("x")</script>';
    renderPanel(demoOffer({ content }));

    const pre = await screen.findByText(
      (_text, element) => element?.tagName === "PRE" && element.textContent === content,
    );
    fireEvent.click(screen.getByText(OFFER_CONTENT_SUMMARY));
    expect(pre).toBeVisible();
    expect(document.querySelector("strong")).toBeNull();
    expect(document.querySelector("script")).toBeNull();
  });
});