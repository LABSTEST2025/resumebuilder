import { formatLanguageLevel } from "../../domain/cv/format";
import type {
  Education,
  Experience,
  Language,
  Link,
  Project,
  SkillCategory,
} from "../../domain/cv/schema";
import { REPEATABLE_SECTION_TEXTS } from "./texts";

function joinParts(parts: string[], fallback: string): string {
  const filled = parts.map((part) => part.trim()).filter((part) => part.length > 0);
  return filled.length > 0 ? filled.join(", ") : fallback;
}

export function linkTitle(entry: Link, index: number): string {
  const label = entry.label.trim();
  if (label.length > 0) {
    return label;
  }
  const url = entry.url.trim();
  return url.length > 0 ? url : REPEATABLE_SECTION_TEXTS.links.blankTitle(index + 1);
}

export function experienceTitle(entry: Experience, index: number): string {
  return joinParts(
    [entry.position, entry.company],
    REPEATABLE_SECTION_TEXTS.experiences.blankTitle(index + 1),
  );
}

export function educationTitle(entry: Education, index: number): string {
  return joinParts(
    [entry.degree, entry.school],
    REPEATABLE_SECTION_TEXTS.educations.blankTitle(index + 1),
  );
}

export function skillCategoryTitle(entry: SkillCategory, index: number): string {
  return joinParts(
    [entry.name],
    REPEATABLE_SECTION_TEXTS.skillCategories.blankTitle(index + 1),
  );
}

export function languageTitle(entry: Language, index: number): string {
  const language = entry.language.trim();
  if (language.length === 0) {
    return REPEATABLE_SECTION_TEXTS.languages.blankTitle(index + 1);
  }
  const level = formatLanguageLevel(entry.level);
  return level.length > 0 ? `${language} (${level})` : language;
}

export function projectTitle(entry: Project, index: number): string {
  return joinParts(
    [entry.name],
    REPEATABLE_SECTION_TEXTS.projects.blankTitle(index + 1),
  );
}
