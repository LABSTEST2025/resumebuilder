import { splitLines } from "../cv/lines";
import type { Cv } from "../cv/schema";
import type { KeyPoints } from "./schema";

export type CoverageStatus = "covered" | "missing";

export interface CoverageItem {
  label: string;
  status: CoverageStatus;
}

export interface CoverageResult {
  required: CoverageItem[];
  preferred: CoverageItem[];
  coveredCount: number;
  requiredCount: number;
}

/**
 * NFKD, diacritics removed, lower case, whitespace compressed. Mirrors
 * `resume_agent.domain.matching.normalize` so both sides reach the same
 * coverage results on the shared fixtures.
 */
export function normalize(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/ß/g, "ss")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Text searched for skill labels (FR21): title, summary, skill category names
 * and skills, experience descriptions and project descriptions.
 */
export function cvSearchText(cv: Cv): string {
  const parts: string[] = [cv.personal.title, cv.summary];

  for (const category of cv.skillCategories) {
    parts.push(category.name, ...splitLines(category.skills));
  }
  for (const experience of cv.experiences) {
    parts.push(experience.description);
  }
  for (const project of cv.projects) {
    parts.push(project.description);
  }

  return parts.join("\n");
}

function statusOf(label: string, normalizedCvText: string): CoverageStatus {
  const needle = normalize(label);
  return needle.length > 0 && normalizedCvText.includes(needle) ? "covered" : "missing";
}

/** Computes required/preferred skill coverage from the real CV (FR21). */
export function computeCoverage(cv: Cv, keyPoints: KeyPoints): CoverageResult {
  const cvText = normalize(cvSearchText(cv));
  const required = keyPoints.requiredSkills.map((label) => ({
    label,
    status: statusOf(label, cvText),
  }));
  const preferred = keyPoints.preferredSkills.map((label) => ({
    label,
    status: statusOf(label, cvText),
  }));

  return {
    required,
    preferred,
    coveredCount: required.filter((item) => item.status === "covered").length,
    requiredCount: required.length,
  };
}
