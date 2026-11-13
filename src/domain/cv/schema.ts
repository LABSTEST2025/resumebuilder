import { z } from "../../../zod";

/** Months stored as two digits; an empty string means "not set". */
export const MONTHS = [
  "",
  "01",
  "02",
  "03",
  "04",
  "05",
  "06",
  "07",
  "08",
  "09",
  "10",
  "11",
  "12",
] as const;

export type Month = (typeof MONTHS)[number];

export const MonthYear = z.object({
  month: z.enum(MONTHS),
  year: z.string().regex(/^(\d{4})?$/),
});

export type MonthYear = z.infer<typeof MonthYear>;

/** `"native"` is displayed as "Langue maternelle". */
export const LANGUAGE_LEVELS = ["", "A1", "A2", "B1", "B2", "C1", "C2", "native"] as const;

export type LanguageLevel = (typeof LANGUAGE_LEVELS)[number];

export const LANGUAGE_LEVEL_LABELS: Record<LanguageLevel, string> = {
  "": "",
  A1: "A1",
  A2: "A2",
  B1: "B1",
  B2: "B2",
  C1: "C1",
  C2: "C2",
  native: "Langue maternelle",
};

export const Link = z.object({
  id: z.string(),
  label: z.string(),
  url: z.string(),
});

export type Link = z.infer<typeof Link>;

export const Personal = z.object({
  fullName: z.string(),
  title: z.string(),
  email: z.string(),
  phone: z.string(),
  city: z.string(),
  links: z.array(Link),
});

export type Personal = z.infer<typeof Personal>;

export const Experience = z.object({
  id: z.string(),
  position: z.string(),
  company: z.string(),
  location: z.string(),
  start: MonthYear,
  end: MonthYear,
  current: z.boolean(),
  /** Plain text: one non-blank line is one bullet. */
  description: z.string(),
});

export type Experience = z.infer<typeof Experience>;

export const Education = z.object({
  id: z.string(),
  degree: z.string(),
  school: z.string(),
  start: MonthYear,
  end: MonthYear,
  honors: z.string(),
});

export type Education = z.infer<typeof Education>;

export const SkillCategory = z.object({
  id: z.string(),
  name: z.string(),
  /** Plain text: one non-blank line is one skill. */
  skills: z.string(),
});

export type SkillCategory = z.infer<typeof SkillCategory>;

export const Language = z.object({
  id: z.string(),
  language: z.string(),
  level: z.enum(LANGUAGE_LEVELS),
});

export type Language = z.infer<typeof Language>;

export const Project = z.object({
  id: z.string(),
  name: z.string(),
  url: z.string(),
  description: z.string(),
});

export type Project = z.infer<typeof Project>;

export const Cv = z.object({
  personal: Personal,
  summary: z.string(),
  experiences: z.array(Experience),
  educations: z.array(Education),
  skillCategories: z.array(SkillCategory),
  languages: z.array(Language),
  projects: z.array(Project),
});

export type Cv = z.infer<typeof Cv>;

export const REPEATABLE_SECTIONS = [
  "links",
  "experiences",
  "educations",
  "skillCategories",
  "languages",
  "projects",
] as const;

export type RepeatableSection = (typeof REPEATABLE_SECTIONS)[number];

/** Entry type for each repeatable section. */
export interface SectionEntryMap {
  links: Link;
  experiences: Experience;
  educations: Education;
  skillCategories: SkillCategory;
  languages: Language;
  projects: Project;
}

/**
 * Runtime schema of one entry per section. Used to validate partial updates
 * coming from the store (`cv/updateEntry`) without trusting their shape.
 */
export const SECTION_ENTRY_SCHEMAS: Record<RepeatableSection, z.AnyZodObject> = {
  links: Link,
  experiences: Experience,
  educations: Education,
  skillCategories: SkillCategory,
  languages: Language,
  projects: Project,
};
