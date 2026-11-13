import { describe, expect, it } from "vitest";

import cvFullJson from "../../../contracts/fixtures/cv-full.json";
import { createEmptyCv } from "./empty";
import { applyProposal, parseTarget, readTarget, type ProposalPayload } from "./proposals";
import { Cv } from "./schema";

function fixture(): Cv {
  return Cv.parse(cvFullJson);
}

describe("parseTarget", () => {
  it("accepts the five allowed targets", () => {
    expect(parseTarget("title")).toEqual({ kind: "title" });
    expect(parseTarget("summary")).toEqual({ kind: "summary" });
    expect(parseTarget("experience:id")).toEqual({ kind: "experience", id: "id" });
    expect(parseTarget("skills:id")).toEqual({ kind: "skills", id: "id" });
    expect(parseTarget("project:id")).toEqual({ kind: "project", id: "id" });
  });

  it("rejects contact fields, empty ids and unknown targets", () => {
    for (const target of [
      "email",
      "phone",
      "city",
      "links:id",
      "start",
      "end",
      "experience:",
      "skills:",
      "project:",
      "unknown",
    ]) {
      expect(parseTarget(target)).toBeNull();
    }
  });
});

describe("readTarget", () => {
  it("reads text targets with their French label", () => {
    const cv = fixture();
    expect(readTarget(cv, "title")).toEqual({
      value: "Développeuse full-stack",
      kind: "text",
      label: "Titre",
    });
    expect(readTarget(cv, "summary")).toMatchObject({ kind: "text", label: "Résumé" });
    expect(readTarget(cv, `project:${cv.projects[0]!.id}`)).toEqual({
      value: "Application locale d'assistance à la rédaction de CV (Next.js, Python).",
      kind: "text",
      label: "Projet : Atelier CV",
    });
  });

  it("reads list targets with their label", () => {
    const cv = fixture();
    expect(readTarget(cv, `experience:${cv.experiences[0]!.id}`)).toEqual({
      value: cv.experiences[0]!.description,
      kind: "list",
      label: "Expérience : Développeuse full-stack — Lumen Santé",
    });
    expect(readTarget(cv, `skills:${cv.skillCategories[0]!.id}`)).toEqual({
      value: "TypeScript\nPython\nSQL",
      kind: "list",
      label: "Compétences : Langages",
    });
  });

  it("uses a numbered fallback when the entry has no name", () => {
    const cv = fixture();
    cv.experiences[0]!.position = "";
    cv.experiences[0]!.company = "";
    cv.skillCategories[0]!.name = "";
    cv.projects[0]!.name = "";

    expect(readTarget(cv, `experience:${cv.experiences[0]!.id}`)?.label).toBe("Expérience n° 1");
    expect(readTarget(cv, `skills:${cv.skillCategories[0]!.id}`)?.label).toBe(
      "Compétences : catégorie n° 1",
    );
    expect(readTarget(cv, `project:${cv.projects[0]!.id}`)?.label).toBe("Projet n° 1");
  });

  it("returns null for every invalid or unknown target", () => {
    const cv = fixture();
    for (const target of [
      "email",
      "phone",
      "city",
      `links:${cv.personal.links[0]!.id}`,
      "start",
      "end",
      "experience:missing",
      "skills:missing",
      "project:missing",
      "unknown",
    ]) {
      expect(readTarget(cv, target)).toBeNull();
    }
  });
});

describe("applyProposal", () => {
  function proposal(cv: Cv, target: string, after: string): ProposalPayload {
    const current = readTarget(cv, target);
    if (current === null) {
      throw new Error("test target must be valid");
    }
    return { proposalId: "p1", target, before: current.value, after };
  }

  it("applies the change only when before strictly matches", () => {
    const cv = fixture();
    const target = `experience:${cv.experiences[0]!.id}`;
    const result = applyProposal(cv, proposal(cv, target, "Nouvelle puce"));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.cv.experiences[0]!.description).toBe("Nouvelle puce");
      expect(cv.experiences[0]!.description).not.toBe("Nouvelle puce");
    }
  });

  it("applies title, summary and project proposals", () => {
    const cv = fixture();
    const secondProject = { ...cv.projects[0]!, id: "second-project", name: "Second" };
    cv.projects.push(secondProject);

    const title = applyProposal(cv, proposal(cv, "title", "Lead"));
    const summary = applyProposal(cv, proposal(cv, "summary", "Profil ciblé"));
    const project = applyProposal(
      cv,
      proposal(cv, `project:${cv.projects[0]!.id}`, "Description"),
    );

    expect(title.ok && title.cv.personal.title).toBe("Lead");
    expect(summary.ok && summary.cv.summary).toBe("Profil ciblé");
    expect(project.ok && project.cv.projects[0]!.description).toBe("Description");
    expect(project.ok && project.cv.projects[1]).toEqual(secondProject);
  });

  it("applies skills proposals to the right category only", () => {
    const cv = fixture();
    const target = `skills:${cv.skillCategories[0]!.id}`;
    const result = applyProposal(cv, proposal(cv, target, "Rust\nGo"));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.cv.skillCategories[0]!.skills).toBe("Rust\nGo");
      expect(result.cv.skillCategories[1]!.skills).toBe(cv.skillCategories[1]!.skills);
    }
  });

  it("reports stale when the current value changed", () => {
    const cv = fixture();
    const target = `skills:${cv.skillCategories[0]!.id}`;
    const payload = { ...proposal(cv, target, "Nouvelle liste"), before: "Ancienne liste" };
    expect(applyProposal(cv, payload)).toEqual({ ok: false, reason: "stale" });
  });

  it("reports invalid for an unknown target or entry", () => {
    const cv = fixture();
    expect(
      applyProposal(cv, { proposalId: "p", target: "email", before: "", after: "x" }),
    ).toEqual({ ok: false, reason: "invalid" });
    expect(
      applyProposal(cv, { proposalId: "p", target: "experience:missing", before: "x", after: "y" }),
    ).toEqual({ ok: false, reason: "invalid" });
  });

  it("does not touch the CV for a stale or invalid proposal", () => {
    const cv = fixture();
    const snapshot = JSON.parse(JSON.stringify(cv)) as Cv;
    applyProposal(cv, { proposalId: "p", target: "title", before: "wrong", after: "x" });
    applyProposal(cv, { proposalId: "p", target: "email", before: "", after: "x" });
    expect(cv).toEqual(snapshot);
  });

  it("works on an empty CV", () => {
    const cv = createEmptyCv();
    const result = applyProposal(cv, {
      proposalId: "p",
      target: "summary",
      before: "",
      after: "Accroche",
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.cv.summary).toBe("Accroche");
      expect(cv.summary).toBe("");
    }
  });
});
