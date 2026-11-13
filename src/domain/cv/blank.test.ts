import { describe, expect, it } from "vitest";

import {
  isCvEmpty,
  isDateAbsent,
  isEntryBlank,
  isSectionEmpty,
  isTextBlank,
} from "./blank";
import { createEmptyCv, createEmptyEntry } from "./empty";
import type { Cv } from "./schema";

function cvWith(patch: Partial<Cv>): Cv {
  return { ...createEmptyCv(), ...patch };
}

describe("blank rules", () => {
  it("treats whitespace-only text as blank", () => {
    expect(isTextBlank("")).toBe(true);
    expect(isTextBlank(" \n\t")).toBe(true);
    expect(isTextBlank("a")).toBe(false);
  });

  it("treats a partial date as absent", () => {
    expect(isDateAbsent({ month: "", year: "" })).toBe(true);
    expect(isDateAbsent({ month: "03", year: "" })).toBe(true);
    expect(isDateAbsent({ month: "", year: "2022" })).toBe(true);
    expect(isDateAbsent({ month: "03", year: "2022" })).toBe(false);
  });

  it("applies one rule per repeatable section", () => {
    expect(isEntryBlank("links", { id: "1", label: " ", url: "" })).toBe(true);
    expect(isEntryBlank("links", { id: "1", label: "GitHub", url: "" })).toBe(false);
    expect(
      isEntryBlank("experiences", {
        ...createEmptyEntry("experiences", "1"),
        current: true,
      }),
    ).toBe(true);
    expect(
      isEntryBlank("experiences", {
        ...createEmptyEntry("experiences", "1"),
        start: { month: "03", year: "" },
      }),
    ).toBe(true);
    expect(
      isEntryBlank("experiences", {
        ...createEmptyEntry("experiences", "1"),
        description: "- \n• ",
      }),
    ).toBe(true);
    expect(
      isEntryBlank("educations", {
        ...createEmptyEntry("educations", "1"),
        honors: "Mention bien",
      }),
    ).toBe(false);
    expect(
      isEntryBlank("skillCategories", {
        ...createEmptyEntry("skillCategories", "1"),
        skills: " - \n ",
      }),
    ).toBe(true);
    expect(
      isEntryBlank("languages", {
        ...createEmptyEntry("languages", "1"),
        level: "A1",
      }),
    ).toBe(false);
    expect(
      isEntryBlank("projects", {
        ...createEmptyEntry("projects", "1"),
        url: "https://example.com",
      }),
    ).toBe(false);
  });

  it("reports an empty section when every entry is blank", () => {
    const cv = cvWith({
      projects: [createEmptyEntry("projects", "1"), createEmptyEntry("projects", "2")],
    });
    expect(isSectionEmpty(cv, "projects")).toBe(true);

    const withContent = cvWith({
      projects: [
        createEmptyEntry("projects", "1"),
        { ...createEmptyEntry("projects", "2"), name: "Atelier CV" },
      ],
    });
    expect(isSectionEmpty(withContent, "projects")).toBe(false);
  });

  it("uses personal links for the links section", () => {
    const cv = cvWith({});
    expect(isSectionEmpty(cv, "links")).toBe(true);
    cv.personal.links = [{ id: "1", label: "GitHub", url: "" }];
    expect(isSectionEmpty(cv, "links")).toBe(false);
  });
});

describe("isCvEmpty", () => {
  it("is true for a freshly created CV", () => {
    expect(isCvEmpty(createEmptyCv())).toBe(true);
  });

  it("stays true with blank entries and partial dates", () => {
    const cv = cvWith({
      experiences: [
        {
          ...createEmptyEntry("experiences", "1"),
          start: { month: "03", year: "" },
          current: true,
        },
      ],
    });
    expect(isCvEmpty(cv)).toBe(true);
  });

  it("becomes false for each kind of content", () => {
    expect(isCvEmpty(cvWith({ summary: "Profil" }))).toBe(false);
    expect(
      isCvEmpty({
        ...createEmptyCv(),
        personal: { ...createEmptyCv().personal, fullName: "Camille" },
      }),
    ).toBe(false);
    expect(
      isCvEmpty(
        cvWith({
          languages: [{ ...createEmptyEntry("languages", "1"), language: "Français" }],
        }),
      ),
    ).toBe(false);
  });
});
