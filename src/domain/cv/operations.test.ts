import { describe, expect, it } from "vitest";

import cvFullJson from "../../../contracts/fixtures/cv-full.json";
import { createEmptyCv } from "./empty";
import {
  addEntry,
  moveEntry,
  removeEntry,
  setPersonalField,
  setSummary,
  updateEntry,
} from "./operations";
import { Cv } from "./schema";

function fixture(): Cv {
  return Cv.parse(cvFullJson);
}

describe("CV operations", () => {
  it("updates a personal field without mutating the input", () => {
    const cv = fixture();
    const updated = setPersonalField(cv, "title", "Lead développeuse");
    expect(updated.personal.title).toBe("Lead développeuse");
    expect(updated.personal.fullName).toBe(cv.personal.fullName);
    expect(cv.personal.title).toBe("Développeuse full-stack");
    expect(updated).not.toBe(cv);
    expect(updated.personal).not.toBe(cv.personal);
  });

  it("updates the summary without mutating the input", () => {
    const cv = fixture();
    const updated = setSummary(cv, "Nouveau profil");
    expect(updated.summary).toBe("Nouveau profil");
    expect(cv.summary).not.toBe("Nouveau profil");
  });

  it("adds a blank entry at the end of the requested section", () => {
    const cv = createEmptyCv();
    const updated = addEntry(cv, "experiences", "new-id");
    expect(updated.experiences).toHaveLength(1);
    expect(updated.experiences[0]).toMatchObject({ id: "new-id", position: "" });
    expect(cv.experiences).toHaveLength(0);
    expect(updated).not.toBe(cv);
    expect(updated.experiences).not.toBe(cv.experiences);
  });

  it("adds links inside the personal block", () => {
    const updated = addEntry(createEmptyCv(), "links", "link-id");
    expect(updated.personal.links).toEqual([{ id: "link-id", label: "", url: "" }]);
  });

  it("ignores a duplicate id", () => {
    const cv = fixture();
    expect(addEntry(cv, "experiences", cv.experiences[0]!.id)).toBe(cv);
  });

  it("updates an entry, strips unknown fields and keeps the id", () => {
    const cv = fixture();
    const id = cv.experiences[0]!.id;
    const updated = updateEntry(cv, "experiences", id, {
      position: "Lead full-stack",
      unknownField: "ignored",
      id: "hijacked",
    });

    expect(updated.experiences[0]!.position).toBe("Lead full-stack");
    expect(updated.experiences[0]!.id).toBe(id);
    expect(updated.experiences[0]).not.toHaveProperty("unknownField");
    expect(cv.experiences[0]!.position).toBe("Développeuse full-stack");
  });

  it("leaves the CV untouched for an invalid patch or an unknown entry", () => {
    const cv = fixture();
    const id = cv.experiences[0]!.id;
    expect(updateEntry(cv, "experiences", id, { position: 42 })).toBe(cv);
    expect(updateEntry(cv, "experiences", "missing", { position: "x" })).toBe(cv);
  });

  it("removes an entry immutably and ignores an unknown id", () => {
    const cv = fixture();
    const id = cv.experiences[0]!.id;
    const updated = removeEntry(cv, "experiences", id);
    expect(updated.experiences.map((entry) => entry.id)).not.toContain(id);
    expect(cv.experiences.map((entry) => entry.id)).toContain(id);
    expect(removeEntry(cv, "experiences", "missing")).toBe(cv);
  });

  it("moves an entry up and down", () => {
    const cv = fixture();
    const [first, second] = cv.experiences;
    const down = moveEntry(cv, "experiences", first!.id, "down");
    expect(down.experiences.map((entry) => entry.id)).toEqual([second!.id, first!.id]);

    const up = moveEntry(down, "experiences", first!.id, "up");
    expect(up.experiences.map((entry) => entry.id)).toEqual([first!.id, second!.id]);
    expect(cv.experiences.map((entry) => entry.id)).toEqual([first!.id, second!.id]);
  });

  it("does nothing at the edges or for an unknown id", () => {
    const cv = fixture();
    const [first, second] = cv.experiences;
    expect(moveEntry(cv, "experiences", first!.id, "up")).toBe(cv);
    expect(moveEntry(cv, "experiences", second!.id, "down")).toBe(cv);
    expect(moveEntry(cv, "experiences", "missing", "up")).toBe(cv);
  });

  it("moves entries in every section, including links", () => {
    const cv = fixture();
    const [firstLink, secondLink] = cv.personal.links;
    const moved = moveEntry(cv, "links", secondLink!.id, "up");
    expect(moved.personal.links.map((link) => link.id)).toEqual([secondLink!.id, firstLink!.id]);
  });

  it("adds, updates and removes entries in every remaining section", () => {
    let cv = createEmptyCv();
    const sections = ["educations", "skillCategories", "languages", "projects"] as const;

    for (const section of sections) {
      cv = addEntry(cv, section, `id-${section}`);
      expect(cv[section]).toHaveLength(1);
    }

    cv = updateEntry(cv, "educations", "id-educations", { degree: "Diplôme" });
    cv = updateEntry(cv, "skillCategories", "id-skillCategories", { name: "Langages" });
    cv = updateEntry(cv, "languages", "id-languages", { language: "Français" });
    cv = updateEntry(cv, "projects", "id-projects", { name: "Atelier CV" });

    expect(cv.educations[0]).toMatchObject({ degree: "Diplôme" });
    expect(cv.skillCategories[0]).toMatchObject({ name: "Langages" });
    expect(cv.languages[0]).toMatchObject({ language: "Français" });
    expect(cv.projects[0]).toMatchObject({ name: "Atelier CV" });

    for (const section of sections) {
      cv = removeEntry(cv, section, `id-${section}`);
      expect(cv[section]).toEqual([]);
    }
  });
});
