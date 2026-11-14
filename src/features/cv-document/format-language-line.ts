import { isTextBlank } from "../../domain/cv/blank";
import type { Language, LanguageLevel } from "../../domain/cv/schema";

/**
 * Level labels of the CV document (UX §4.1.3), deliberately distinct from
 * `LANGUAGE_LEVEL_LABELS` which are the editor's labels (UX §4.1.2): the sheet
 * reads "Français (langue maternelle)", with a lowercase "l", while the editor
 * field shows "Langue maternelle".
 */
const DOCUMENT_LEVEL_LABELS: Record<LanguageLevel, string> = {
  "": "",
  A1: "A1",
  A2: "A2",
  B1: "B1",
  B2: "B2",
  C1: "C1",
  C2: "C2",
  native: "langue maternelle",
};

/** One language as it appears on the sheet: "Français (langue maternelle)". */
export function formatLanguage(language: Language): string {
  const name = language.language.trim();
  const level = DOCUMENT_LEVEL_LABELS[language.level];

  if (name.length > 0 && level.length > 0) {
    return `${name} (${level})`;
  }
  return name.length > 0 ? name : level;
}

/**
 * The single language line of the CV: "Français (langue maternelle), Anglais
 * (C1), Espagnol (B1)"; an unset level renders the language alone, and blank
 * entries are omitted (FR10).
 */
export function formatLanguageLine(languages: readonly Language[]): string {
  return languages
    .filter((language) => !isTextBlank(language.language) || language.level !== "")
    .map((language) => formatLanguage(language))
    .filter((line) => line.length > 0)
    .join(", ");
}
