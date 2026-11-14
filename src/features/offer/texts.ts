import { formatCharacterCount } from "../../domain/offer/messages";
import { MAX_OFFER_CONTENT_LENGTH, type OfferSource } from "../../domain/offer/schema";

/** Every visible string of the Offer tab, word for word from UX §4.2 / §6.2. */

export const ANALYZE_OFFER_TITLE = "Analyser une offre";
export const ANALYZE_NEW_OFFER_TITLE = "Analyser une nouvelle offre";
export const REPLACES_ACTIVE_OFFER = "Elle remplacera l'offre active.";
export const ANALYZE_OFFER_HINT =
  "Collez le lien d'une offre d'emploi. La page est récupérée par l'application, puis analysée.";

export const URL_LABEL = "Lien de l'offre";
export const URL_PLACEHOLDER = "https:// …";
export const ANALYZE_URL_BUTTON = "Analyser l'offre";
export const ANALYZE_TEXT_BUTTON = "Analyser le texte";
export const PASTE_TOGGLE = "Coller le texte de l'offre à la place";
export const PASTE_LABEL = "Texte de l'offre";

export const ANALYZING_BUTTON = "Analyse en cours…";
export const ANALYZING_STATUS =
  "Récupération de la page et extraction des points clés. Cela peut prendre jusqu'à 30 secondes.";

export const ACTIVE_OFFER_TITLE = "Offre active";
export const EMPTY_OFFER_TEXT =
  "Aucune offre active. Collez le lien d'une offre d'emploi : ses points clés s'afficheront ici et l'assistant pourra comparer votre CV.";
export const ANALYZED_AT_PREFIX = "Analysée le";

export const COMPANY_LABEL = "Entreprise";
export const LOCATION_LABEL = "Lieu";
export const CONTRACT_LABEL = "Type de contrat";
export const SOURCE_LABEL = "Source";
export const NOT_SPECIFIED = "Non précisé";
export const NOTHING_IDENTIFIED = "Aucun élément identifié";
export const COMPLETE_CV_HINT = "Complétez votre CV pour obtenir des suggestions";
export const PASTED_TEXT_SOURCE = "Texte collé";

export const MISSIONS_TITLE = "Missions";
export const REQUIRED_SKILLS_TITLE = "Compétences requises";
export const PREFERRED_SKILLS_TITLE = "Compétences appréciées";
export const KEYWORDS_TITLE = "Mots-clés";
export const CV_HIGHLIGHTS_TITLE = "Points du CV à mettre en avant";

export const TRUNCATED_TITLE = "Offre tronquée";
export const TRUNCATED_TEXT = "Seuls les 50 000 premiers caractères ont été analysés.";
export const OFFER_CONTENT_SUMMARY = "Texte de l'offre analysé";

/** Visible counter under the paste area (UX §4.2.1). */
export function characterCounterLabel(count: number): string {
  return `${formatCharacterCount(count)} / ${formatCharacterCount(MAX_OFFER_CONTENT_LENGTH)} caractères`;
}

/** Domain shown in the source link (FR18). */
export function offerSourceHost(source: OfferSource): string | null {
  if (source.kind === "text") {
    return null;
  }
  return new URL(source.url).hostname;
}

/** Accessible label of the source link (UX §4.2.2). */
export function sourceLinkLabel(host: string): string {
  return `Ouvrir l'offre d'origine sur ${host} (nouvel onglet)`;
}

/**
 * "Analysée le 13/11/2026 à 09:42" in the browser's local time. An invalid
 * timestamp (never produced by the agent) yields an empty string rather than
 * "Invalid Date" in the interface.
 */
export function formatAnalyzedAt(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const parts = new Intl.DateTimeFormat("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes): string =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${value("day")}/${value("month")}/${value("year")} à ${value("hour")}:${value("minute")}`;
}