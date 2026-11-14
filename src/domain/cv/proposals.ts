import type { Cv, Experience, Project, SkillCategory } from "./schema";

export type TargetKind = "text" | "list";

export interface TargetValue {
  value: string;
  kind: TargetKind;
  label: string;
}

export interface ProposalPayload {
  proposalId: string;
  target: string;
  before: string;
  after: string;
}

export type ApplyResult = { ok: true; cv: Cv } | { ok: false; reason: "stale" | "invalid" };

export type ParsedTarget =
  | { kind: "title" }
  | { kind: "summary" }
  | { kind: "experience"; id: string }
  | { kind: "skills"; id: string }
  | { kind: "project"; id: string };

const TARGET_PREFIXES = ["experience:", "skills:", "project:"] as const;

function nonBlank(value: string): boolean {
  return value.trim().length > 0;
}

/**
 * Parses a proposal target. Only the five targets allowed by FR22 are valid;
 * contact fields, links and dates are never proposal targets.
 */
export function parseTarget(target: string): ParsedTarget | null {
  if (target === "title") {
    return { kind: "title" };
  }
  if (target === "summary") {
    return { kind: "summary" };
  }

  for (const prefix of TARGET_PREFIXES) {
    if (target.startsWith(prefix)) {
      const id = target.slice(prefix.length);
      if (id.length === 0) {
        return null;
      }
      if (prefix === "experience:") {
        return { kind: "experience", id };
      }
      if (prefix === "skills:") {
        return { kind: "skills", id };
      }
      return { kind: "project", id };
    }
  }

  return null;
}

function experienceLabel(experience: Experience, index: number): string {
  const parts = [experience.position.trim(), experience.company.trim()].filter(nonBlank);
  return parts.length > 0
    ? `Expérience : ${parts.join(" — ")}`
    : `Expérience n° ${index + 1}`;
}

function skillCategoryLabel(category: SkillCategory, index: number): string {
  const name = category.name.trim();
  return name.length > 0 ? `Compétences : ${name}` : `Compétences : catégorie n° ${index + 1}`;
}

function projectLabel(project: Project, index: number): string {
  const name = project.name.trim();
  return name.length > 0 ? `Projet : ${name}` : `Projet n° ${index + 1}`;
}

/**
 * Reads the current value of a target, with the label shown on the proposal
 * card (UX §4.3.4). Returns null for invalid or unknown targets.
 */
export function readTarget(cv: Cv, target: string): TargetValue | null {
  const parsed = parseTarget(target);
  if (parsed === null) {
    return null;
  }

  switch (parsed.kind) {
    case "title":
      return { value: cv.personal.title, kind: "text", label: "Titre" };
    case "summary":
      return { value: cv.summary, kind: "text", label: "Résumé" };
    case "experience": {
      const index = cv.experiences.findIndex((entry) => entry.id === parsed.id);
      const experience = cv.experiences[index];
      if (!experience) {
        return null;
      }
      return {
        value: experience.description,
        kind: "list",
        label: experienceLabel(experience, index),
      };
    }
    case "skills": {
      const index = cv.skillCategories.findIndex((entry) => entry.id === parsed.id);
      const category = cv.skillCategories[index];
      if (!category) {
        return null;
      }
      return {
        value: category.skills,
        kind: "list",
        label: skillCategoryLabel(category, index),
      };
    }
    case "project": {
      const index = cv.projects.findIndex((entry) => entry.id === parsed.id);
      const project = cv.projects[index];
      if (!project) {
        return null;
      }
      return {
        value: project.description,
        kind: "text",
        label: projectLabel(project, index),
      };
    }
  }
}

/**
 * Applies a proposal only when the current value strictly equals `before`.
 * Stale and invalid proposals leave the CV untouched.
 */
export function applyProposal(cv: Cv, proposal: ProposalPayload): ApplyResult {
  const parsed = parseTarget(proposal.target);
  if (parsed === null) {
    return { ok: false, reason: "invalid" };
  }

  const current = readTarget(cv, proposal.target);
  if (current === null) {
    return { ok: false, reason: "invalid" };
  }
  if (current.value !== proposal.before) {
    return { ok: false, reason: "stale" };
  }

  switch (parsed.kind) {
    case "title":
      return { ok: true, cv: { ...cv, personal: { ...cv.personal, title: proposal.after } } };
    case "summary":
      return { ok: true, cv: { ...cv, summary: proposal.after } };
    case "experience":
      return {
        ok: true,
        cv: {
          ...cv,
          experiences: cv.experiences.map((entry) =>
            entry.id === parsed.id ? { ...entry, description: proposal.after } : entry,
          ),
        },
      };
    case "skills":
      return {
        ok: true,
        cv: {
          ...cv,
          skillCategories: cv.skillCategories.map((entry) =>
            entry.id === parsed.id ? { ...entry, skills: proposal.after } : entry,
          ),
        },
      };
    case "project":
      return {
        ok: true,
        cv: {
          ...cv,
          projects: cv.projects.map((entry) =>
            entry.id === parsed.id ? { ...entry, description: proposal.after } : entry,
          ),
        },
      };
  }
}
