import { createEmptyEntry } from "./empty";
import {
  SECTION_ENTRY_SCHEMAS,
  type Cv,
  type RepeatableSection,
  type SectionEntryMap,
} from "./schema";

export type PersonalTextField = "fullName" | "title" | "email" | "phone" | "city";

export type MoveDirection = "up" | "down";

function entriesOf(cv: Cv, section: RepeatableSection): SectionEntryMap[RepeatableSection][] {
  switch (section) {
    case "links":
      return cv.personal.links;
    case "experiences":
      return cv.experiences;
    case "educations":
      return cv.educations;
    case "skillCategories":
      return cv.skillCategories;
    case "languages":
      return cv.languages;
    case "projects":
      return cv.projects;
  }
}

function withEntries(
  cv: Cv,
  section: RepeatableSection,
  entries: SectionEntryMap[RepeatableSection][],
): Cv {
  switch (section) {
    case "links":
      return { ...cv, personal: { ...cv.personal, links: entries as Cv["personal"]["links"] } };
    case "experiences":
      return { ...cv, experiences: entries as Cv["experiences"] };
    case "educations":
      return { ...cv, educations: entries as Cv["educations"] };
    case "skillCategories":
      return { ...cv, skillCategories: entries as Cv["skillCategories"] };
    case "languages":
      return { ...cv, languages: entries as Cv["languages"] };
    case "projects":
      return { ...cv, projects: entries as Cv["projects"] };
  }
}

/** Updates one personal information field and returns a new CV. */
export function setPersonalField(cv: Cv, field: PersonalTextField, value: string): Cv {
  return { ...cv, personal: { ...cv.personal, [field]: value } };
}

/** Updates the summary / headline and returns a new CV. */
export function setSummary(cv: Cv, value: string): Cv {
  return { ...cv, summary: value };
}

/**
 * Appends a blank entry with the caller-provided id. A duplicate id is ignored
 * so the "unique id per section" invariant is preserved.
 */
export function addEntry(cv: Cv, section: RepeatableSection, id: string): Cv {
  const entries = entriesOf(cv, section);
  if (entries.some((entry) => entry.id === id)) {
    return cv;
  }

  const entry = createEmptyEntry(section, id);
  return withEntries(cv, section, [...entries, entry]);
}

/**
 * Applies a partial patch to one entry. The patch is validated by the entry
 * schema, so unknown fields are dropped and invalid values leave the CV
 * untouched. The id can never be changed.
 */
export function updateEntry(
  cv: Cv,
  section: RepeatableSection,
  id: string,
  patch: Record<string, unknown>,
): Cv {
  const entries = entriesOf(cv, section);
  const index = entries.findIndex((entry) => entry.id === id);
  if (index === -1) {
    return cv;
  }

  const parsed = SECTION_ENTRY_SCHEMAS[section].omit({ id: true }).partial().safeParse(patch);
  if (!parsed.success) {
    return cv;
  }

  const updated = entries.map((entry, entryIndex) =>
    entryIndex === index ? { ...entry, ...parsed.data, id: entry.id } : entry,
  );
  return withEntries(cv, section, updated);
}

/** Removes one entry; an unknown id leaves the CV untouched. */
export function removeEntry(cv: Cv, section: RepeatableSection, id: string): Cv {
  const entries = entriesOf(cv, section);
  const remaining = entries.filter((entry) => entry.id !== id);
  if (remaining.length === entries.length) {
    return cv;
  }
  return withEntries(cv, section, remaining);
}

/** Moves an entry one rank up or down; edges and unknown ids are no-ops. */
export function moveEntry(
  cv: Cv,
  section: RepeatableSection,
  id: string,
  direction: MoveDirection,
): Cv {
  const entries = entriesOf(cv, section);
  const index = entries.findIndex((entry) => entry.id === id);
  if (index === -1) {
    return cv;
  }

  const targetIndex = direction === "up" ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= entries.length) {
    return cv;
  }

  const next = [...entries];
  const [moved] = next.splice(index, 1);
  if (!moved) {
    return cv;
  }
  next.splice(targetIndex, 0, moved);
  return withEntries(cv, section, next);
}
