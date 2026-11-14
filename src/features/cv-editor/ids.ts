import type { RepeatableSection } from "../../domain/cv/schema";

/** DOM ids shared by the section headings, the jump links and the focus fallbacks. */
export const SECTION_IDS = {
  identity: "cv-identity",
  profile: "cv-profile",
  experiences: "cv-experiences",
  educations: "cv-educations",
  skills: "cv-skills",
  languages: "cv-languages",
  projects: "cv-projects",
} as const;

export function headingId(sectionId: string): string {
  return `${sectionId}-title`;
}

/** Add button of a repeatable section; also the focus fallback after a full removal. */
export function addButtonId(section: RepeatableSection): string {
  return `cv-add-${section}`;
}
