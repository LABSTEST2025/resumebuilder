import { describe, expect, it } from "vitest";

import analyzeOkJson from "../../contracts/fixtures/analyze-ok.json";
import cvEmptyJson from "../../contracts/fixtures/cv-empty.json";
import cvFullJson from "../../contracts/fixtures/cv-full.json";
import expectations from "../../contracts/fixtures/expectations.json";
import offerDemo from "../../contracts/fixtures/offer-demo.json";
import { splitLines } from "./cv/lines";
import { readTarget } from "./cv/proposals";
import { Cv } from "./cv/schema";
import { computeCoverage } from "./offer/matching";
import { ActiveOffer, AnalyzeOk, KeyPoints } from "./offer/schema";

function loadCv(fixture: string): Cv {
  if (fixture === "cv-full.json") {
    return Cv.parse(cvFullJson);
  }
  if (fixture === "cv-empty.json") {
    return Cv.parse(cvEmptyJson);
  }
  throw new Error(`Unknown CV fixture: ${fixture}`);
}

function loadKeyPoints(fixture: string): KeyPoints {
  if (fixture === "offerDemo") {
    return KeyPoints.parse(expectations.offerDemo);
  }
  throw new Error(`Unknown key points fixture: ${fixture}`);
}

describe("shared contract fixtures", () => {
  it("validates every CV fixture with the Zod schema", () => {
    expect(Cv.safeParse(cvFullJson).success).toBe(true);
    expect(Cv.safeParse(cvEmptyJson).success).toBe(true);
  });

  it("validates the demo key points and builds a valid active offer", () => {
    const keyPoints = KeyPoints.parse(expectations.offerDemo);
    const activeOffer = ActiveOffer.parse({
      id: "00000000-0000-4000-8000-000000000001",
      source: { kind: "url", url: offerDemo.url },
      analyzedAt: "2026-11-13T09:42:00Z",
      content: offerDemo.text,
      truncated: false,
      cvWasEmpty: false,
      keyPoints,
    });

    expect(activeOffer.keyPoints).toEqual(keyPoints);
  });

  it("validates the AnalyzeOk sample the agent produces with the Zod contract", () => {
    const parsed = AnalyzeOk.parse(analyzeOkJson);

    expect(parsed.offer.keyPoints).toEqual(KeyPoints.parse(expectations.offerDemo));
    expect(parsed.offer.analyzedAt).toBe("2026-11-13T09:42:00Z");
    // A type drift the old key-set check missed must now fail here.
    expect(() =>
      AnalyzeOk.parse({
        offer: { ...analyzeOkJson.offer, analyzedAt: "13/11/2026 à 09:42" },
      }),
    ).toThrow();
    expect(() =>
      AnalyzeOk.parse({ offer: { ...analyzeOkJson.offer, source: { kind: "url", url: "nope" } } }),
    ).toThrow();
  });

  it("publishes the shared A2UI catalog id", () => {
    expect(expectations.catalogId).toBe("copilotkit://atelier-cv-catalog");
  });

  it("reads every target case with the same value, kind and label", () => {
    const cv = loadCv(expectations.targetReads.cvFixture);
    for (const testCase of expectations.targetReads.cases) {
      expect(readTarget(cv, testCase.target), testCase.target).toEqual(testCase.expected);
    }
  });

  it("splits every split-lines case the same way", () => {
    for (const testCase of expectations.splitLines) {
      expect(splitLines(testCase.text), JSON.stringify(testCase.text)).toEqual(testCase.lines);
    }
  });

  it("reaches the expected coverage for every coverage case", () => {
    for (const testCase of expectations.coverage) {
      const coverage = computeCoverage(
        loadCv(testCase.cvFixture),
        loadKeyPoints(testCase.keyPoints),
      );

      expect(coverage.required, testCase.cvFixture).toEqual(testCase.required);
      expect(coverage.preferred, testCase.cvFixture).toEqual(testCase.preferred);
      expect(coverage.coveredCount, testCase.cvFixture).toBe(testCase.coveredCount);
      expect(coverage.requiredCount, testCase.cvFixture).toBe(testCase.requiredCount);
    }
  });
});
