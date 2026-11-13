import { describe, expect, it } from "vitest";

import { createEmptyCv, createEmptyEntry } from "./empty";
import { REPEATABLE_SECTIONS } from "./schema";

describe("empty CV factories", () => {
  it("builds an empty personal block and empty sections", () => {
    const cv = createEmptyCv();
    expect(cv.personal.fullName).toBe("");
    expect(cv.personal.links).toEqual([]);
    expect(cv.summary).toBe("");
    expect(cv.experiences).toEqual([]);
    expect(cv.projects).toEqual([]);
  });

  it("returns independent objects on every call", () => {
    const first = createEmptyCv();
    const second = createEmptyCv();
    first.personal.fullName = "Camille";
    expect(second.personal.fullName).toBe("");
  });

  it("builds a blank entry for every repeatable section", () => {
    for (const section of REPEATABLE_SECTIONS) {
      const entry = createEmptyEntry(section, `id-${section}`);
      expect(entry.id).toBe(`id-${section}`);
    }
  });

  it("builds the documented default values", () => {
    expect(createEmptyEntry("languages", "x")).toEqual({ id: "x", language: "", level: "" });
    expect(createEmptyEntry("experiences", "x")).toMatchObject({
      id: "x",
      current: false,
      start: { month: "", year: "" },
      end: { month: "", year: "" },
    });
    expect(createEmptyEntry("links", "x")).toEqual({ id: "x", label: "", url: "" });
  });
});
