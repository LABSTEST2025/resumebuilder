import type { Cv, MonthYear, RepeatableSection, SectionEntryMap } from "./schema";

function emptyMonthYear(): MonthYear {
  return { month: "", year: "" };
}

type EntryFactories = {
  [K in RepeatableSection]: (id: string) => SectionEntryMap[K];
};

const ENTRY_FACTORIES: EntryFactories = {
  links: (id) => ({ id, label: "", url: "" }),
  experiences: (id) => ({
    id,
    position: "",
    company: "",
    location: "",
    start: emptyMonthYear(),
    end: emptyMonthYear(),
    current: false,
    description: "",
  }),
  educations: (id) => ({
    id,
    degree: "",
    school: "",
    start: emptyMonthYear(),
    end: emptyMonthYear(),
    honors: "",
  }),
  skillCategories: (id) => ({ id, name: "", skills: "" }),
  languages: (id) => ({ id, language: "", level: "" }),
  projects: (id) => ({ id, name: "", url: "", description: "" }),
};

/** Builds a blank entry of the requested section; the caller owns the id. */
export function createEmptyEntry<S extends RepeatableSection>(
  section: S,
  id: string,
): SectionEntryMap[S] {
  return ENTRY_FACTORIES[section](id);
}

/** Builds the empty CV used before hydration and after a corrupt persistence. */
export function createEmptyCv(): Cv {
  return {
    personal: {
      fullName: "",
      title: "",
      email: "",
      phone: "",
      city: "",
      links: [],
    },
    summary: "",
    experiences: [],
    educations: [],
    skillCategories: [],
    languages: [],
    projects: [],
  };
}
