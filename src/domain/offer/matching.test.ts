import { describe, expect, it } from "vitest";

import cvEmptyJson from "../../../contracts/fixtures/cv-empty.json";
import cvFullJson from "../../../contracts/fixtures/cv-full.json";
import expectations from "../../../contracts/fixtures/expectations.json";
import { Cv } from "../cv/schema";
import { computeCoverage, cvSearchText, normalize } from "./matching";
import { KeyPoints } from "./schema";

const cvFull = Cv.parse(cvFullJson);
const keyPoints = KeyPoints.parse(expectations.offerDemo);

describe("normalize", () => {
  it("ignores case, accents and repeated whitespace", () => {
    expect(normalize("  Développeuse   FULL-STACK ")).toBe("developpeuse full-stack");
    expect(normalize("Norme FHIR")).toBe("norme fhir");
    expect(normalize("Straße")).toBe("strasse");
  });
});

describe("cvSearchText", () => {
  it("collects title, summary, skills, experience and project descriptions", () => {
    const text = cvSearchText(cvFull);
    expect(text).toContain("Développeuse full-stack");
    expect(text).toContain("React");
    expect(text).toContain("Langages");
    expect(text).toContain("téléconsultation");
    expect(text).toContain("rédaction de CV");
  });
});

describe("computeCoverage", () => {
  it("classifies required and preferred skills from the real CV", () => {
    const coverage = computeCoverage(cvFull, keyPoints);
    expect(coverage.required).toEqual([
      { label: "React", status: "covered" },
      { label: "TypeScript", status: "covered" },
      { label: "Python", status: "covered" },
      { label: "PostgreSQL", status: "missing" },
      { label: "Kubernetes", status: "missing" },
    ]);
    expect(coverage.preferred).toEqual([
      { label: "Docker", status: "covered" },
      { label: "Norme FHIR", status: "missing" },
      { label: "Expérience dans le secteur de la santé", status: "missing" },
    ]);
    expect(coverage.coveredCount).toBe(3);
    expect(coverage.requiredCount).toBe(5);
  });

  it("marks everything missing for an empty CV", () => {
    const coverage = computeCoverage(Cv.parse(cvEmptyJson), keyPoints);
    expect(coverage.coveredCount).toBe(0);
    expect(coverage.required.every((item) => item.status === "missing")).toBe(true);
  });

  it("matches accents and case in labels", () => {
    const cv = Cv.parse(cvFullJson);
    cv.summary = "Expérience dans le SECTEUR DE LA SANTE";
    const coverage = computeCoverage(cv, keyPoints);
    expect(coverage.preferred[2]!.status).toBe("covered");
  });

  it("ignores blank labels", () => {
    const coverage = computeCoverage(cvFull, { ...keyPoints, requiredSkills: ["  "] });
    expect(coverage.required).toEqual([{ label: "  ", status: "missing" }]);
    expect(coverage.requiredCount).toBe(1);
  });
});
