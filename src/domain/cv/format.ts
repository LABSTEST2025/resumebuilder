import { LANGUAGE_LEVEL_LABELS, type Cv, type LanguageLevel, type Link, type MonthYear } from "./schema";

/** Separator used between two dates in the CV preview ("03/2022 – en cours"). */
export const DATE_RANGE_SEPARATOR = " – ";

/**
 * Formats a complete date as `MM/AAAA`. A partial date (missing month or year)
 * is considered absent and renders as an empty string.
 */
export function formatMonthYear(date: MonthYear): string {
  if (date.month === "" || date.year === "") {
    return "";
  }
  return `${date.month}/${date.year}`;
}

/**
 * Formats a date range. `current` replaces the end date with "en cours"; a
 * missing date is omitted rather than shown partially.
 */
export function formatDateRange(start: MonthYear, end: MonthYear, current: boolean): string {
  const from = formatMonthYear(start);
  const to = current ? "en cours" : formatMonthYear(end);

  if (from.length > 0 && to.length > 0) {
    return `${from}${DATE_RANGE_SEPARATOR}${to}`;
  }
  return from.length > 0 ? from : to;
}

/** Removes the URL scheme so links render as "adresse sans https://". */
export function withoutProtocol(url: string): string {
  return url.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
}

/**
 * Formats one personal link: "Libellé : adresse", or only the available part.
 * Empty parts never leave an orphan separator.
 */
export function formatLink(link: Pick<Link, "label" | "url">): string {
  const label = link.label.trim();
  const address = withoutProtocol(link.url);

  if (label.length > 0 && address.length > 0) {
    return `${label} : ${address}`;
  }
  return label.length > 0 ? label : address;
}

/** French label of a language level; an unset level renders as "". */
export function formatLanguageLevel(level: LanguageLevel): string {
  return LANGUAGE_LEVEL_LABELS[level];
}

function sanitizeFileName(fullName: string): string {
  return fullName
    .normalize("NFC")
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[^\p{L}\p{N}\-_ ]/gu, "")
    .replace(/ +/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * PDF file name defined by UX §4.1.4: "CV-<name>.pdf" with spaces replaced by
 * "-", accents kept, other unsafe characters removed, or "CV.pdf" when the
 * name is empty.
 */
export function pdfFileName(cv: Pick<Cv, "personal">): string {
  const name = sanitizeFileName(cv.personal.fullName);
  return name.length > 0 ? `CV-${name}.pdf` : "CV.pdf";
}
