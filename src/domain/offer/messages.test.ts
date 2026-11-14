import { describe, expect, it } from "vitest";

import {
  INVALID_URL_MESSAGE,
  OFFER_ERROR_MESSAGES,
  offerErrorMessage,
  textTooLongMessage,
} from "./messages";
import { OFFER_ERROR_CODES } from "./schema";

describe("offer error messages", () => {
  it("has a French title and next step for every error code", () => {
    for (const code of OFFER_ERROR_CODES) {
      expect(offerErrorMessage(code).title.length).toBeGreaterThan(0);
      expect(offerErrorMessage(code).nextStep.length).toBeGreaterThan(0);
    }
    expect(Object.keys(OFFER_ERROR_MESSAGES).sort()).toEqual([...OFFER_ERROR_CODES].sort());
  });

  it("uses the exact UX §6.3 strings", () => {
    expect(OFFER_ERROR_MESSAGES.url_scheme_not_allowed.title).toBe("Adresse non autorisée");
    expect(OFFER_ERROR_MESSAGES.url_host_not_allowed.nextStep).toContain("réseau local ou privé");
    expect(OFFER_ERROR_MESSAGES.fetch_timeout.title).toBe("Délai dépassé");
    expect(OFFER_ERROR_MESSAGES.text_too_long.nextStep).toContain("50 000 caractères");
    expect(OFFER_ERROR_MESSAGES.model_not_configured.nextStep).toContain("OPENROUTER_API_KEY");
    expect(OFFER_ERROR_MESSAGES.agent_unreachable.title).toBe("Assistant injoignable");
    expect(INVALID_URL_MESSAGE).toBe(
      "Saisissez une adresse complète commençant par http:// ou https://",
    );
  });

  it("falls back to the generic analysis failure for protocol-level codes", () => {
    // UX §6.3 has no row for these two codes; they must never be shown raw.
    expect(OFFER_ERROR_MESSAGES.invalid_request).toEqual(
      OFFER_ERROR_MESSAGES.model_unreachable,
    );
    expect(OFFER_ERROR_MESSAGES.text_empty).toEqual(OFFER_ERROR_MESSAGES.model_unreachable);
    expect(OFFER_ERROR_MESSAGES.invalid_request.title).not.toBe("Requête invalide");
    expect(OFFER_ERROR_MESSAGES.text_empty.title).not.toBe("Texte vide");
  });

  it("interpolates the pasted text length", () => {
    expect(textTooLongMessage(51_000)).toBe(
      "Le texte dépasse 50 000 caractères (51 000). Raccourcissez-le avant l'analyse.",
    );
  });
});
