import type { OfferErrorCode } from "./schema";

export interface OfferErrorMessage {
  /** Bold alert title from UX §6.3. */
  title: string;
  /** Sentence that follows the title and tells the user what to do next. */
  nextStep: string;
}

/**
 * UX §6.3 has no row for the two protocol-level codes: `invalid_request` (the
 * request body did not match the contract) and `text_empty` (the pasted text
 * was blank). Both are prevented by the interface, so surfacing a technical
 * code would only confuse the user; they fall back on the generic analysis
 * failure, whose title and next step are taken word for word from UX §6.3.
 */
const GENERIC_ANALYSIS_ERROR: OfferErrorMessage = {
  title: "L'analyse a échoué",
  nextStep: "Le modèle n'a pas répondu. L'offre active n'a pas changé. Réessayez dans un instant.",
};

/**
 * French display strings from UX §6.3. Every `OfferErrorCode` has an entry so
 * the offer panel never shows a raw code (FR16).
 */
export const OFFER_ERROR_MESSAGES: Record<OfferErrorCode, OfferErrorMessage> = {
  invalid_request: GENERIC_ANALYSIS_ERROR,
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
  text_empty: GENERIC_ANALYSIS_ERROR,
  text_too_long: {
    title: "Texte trop long",
    nextStep: "Le texte dépasse 50 000 caractères ({n}). Raccourcissez-le avant l'analyse.",
  },
  model_not_configured: {
    title: "Modèle non configuré",
    nextStep: "Définissez OPENROUTER_API_KEY dans le fichier .env, puis relancez l'application.",
  },
  model_unreachable: GENERIC_ANALYSIS_ERROR,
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

/** Inline validation message for an incomplete URL (UX §6.3). */
export const INVALID_URL_MESSAGE =
  "Saisissez une adresse complète commençant par http:// ou https://";

/** Returns the French title and next step for an offer error code. */
export function offerErrorMessage(code: OfferErrorCode): OfferErrorMessage {
  return OFFER_ERROR_MESSAGES[code];
}

/**
 * Formats a character count with plain spaces, exactly as UX §6.3 shows it
 * ("52 310"), independently of the browser locale.
 */
export function formatCharacterCount(count: number): string {
  return String(count).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

/** Inline message when the pasted text exceeds 50 000 characters. */
export function textTooLongMessage(characterCount: number): string {
  return OFFER_ERROR_MESSAGES.text_too_long.nextStep.replace(
    "{n}",
    formatCharacterCount(characterCount),
  );
}
