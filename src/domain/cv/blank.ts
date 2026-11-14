import { splitLines } from "./lines";
import {
  REPEATABLE_SECTIONS,
  type Cv,
  type MonthYear,
  type RepeatableSection,
  type SectionEntryMap,
} from "./schema";

/** A field is blank when it only contains whitespace. */
export function isTextBlank(value: string): boolean {
  return value.trim().length === 0;
}

/**
 * A partial date (no month or no year) is displayed nowhere and therefore
 * counts as absent (architecture §5).
 */
export function isDateAbsent(date: MonthYear): boolean {
  return date.month === "" || date.year === "";
}

function noLines(value: string): boolean {
  return splitLines(value).length === 0;
}

type BlankRules = {
  [K in RepeatableSection]: (entry: SectionEntryMap[K]) => boolean;
};

const BLANK_RULES: BlankRules = {
  links: (entry) => isTextBlank(entry.label) && isTextBlank(entry.url),
  experiences: (entry) =>
    isTextBlank(entry.position) &&
    isTextBlank(entry.company) &&
    isTextBlank(entry.location) &&
    isDateAbsent(entry.start) &&
    isDateAbsent(entry.end) &&
    noLines(entry.description),
  educations: (entry) =>
    isTextBlank(entry.degree) &&
    isTextBlank(entry.school) &&
    isDateAbsent(entry.start) &&
    isDateAbsent(entry.end) &&
    isTextBlank(entry.honors),
  skillCategories: (entry) => isTextBlank(entry.name) && noLines(entry.skills),
  languages: (entry) => isTextBlank(entry.language) && entry.level === "",
  projects: (entry) =>
    isTextBlank(entry.name) && isTextBlank(entry.url) && isTextBlank(entry.description),
};

/**
 * An entry is blank when every text field is blank, its dates are missing a
 * month or a year; `current` is ignored. A blank entry is never rendered
 * (FR10).
 */
export function isEntryBlank<S extends RepeatableSection>(
  section: S,
  entry: SectionEntryMap[S],
): boolean {
  return BLANK_RULES[section](entry);
}

/** A repeatable section is empty when all its entries are blank (FR10). */
export function isSectionEmpty(cv: Cv, section: RepeatableSection): boolean {
  switch (section) {
    case "links":
      return cv.personal.links.every((entry) => isEntryBlank("links", entry));
    case "experiences":
      return cv.experiences.every((entry) => isEntryBlank("experiences", entry));
    case "educations":
      return cv.educations.every((entry) => isEntryBlank("educations", entry));
    case "skillCategories":
      return cv.skillCategories.every((entry) => isEntryBlank("skillCategories", entry));
    case "languages":
      return cv.languages.every((entry) => isEntryBlank("languages", entry));
    case "projects":
      return cv.projects.every((entry) => isEntryBlank("projects", entry));
  }
}

/** True when the CV has no content at all; the PDF export is then disabled. */
export function isCvEmpty(cv: Cv): boolean {
  const { personal } = cv;
  const personalIsBlank =
    isTextBlank(personal.fullName) &&
    isTextBlank(personal.title) &&
    isTextBlank(personal.email) &&
    isTextBlank(personal.phone) &&
    isTextBlank(personal.city);

  return (
    personalIsBlank &&
    isTextBlank(cv.summary) &&
    REPEATABLE_SECTIONS.every((section) => isSectionEmpty(cv, section))
  );
}
