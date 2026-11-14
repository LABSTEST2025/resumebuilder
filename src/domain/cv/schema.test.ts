import { describe, expect, it } from "vitest";

import cvEmptyJson from "../../../contracts/fixtures/cv-empty.json";
import cvFullJson from "../../../contracts/fixtures/cv-full.json";
import { Cv, LANGUAGE_LEVELS, MONTHS } from "./schema";

describe("CV schema", () => {
  it("accepts the full and empty fixture CVs", () => {
    expect(Cv.safeParse(cvFullJson).success).toBe(true);
    expect(Cv.safeParse(cvEmptyJson).success).toBe(true);
  });

  it("rejects an unknown month", () => {
    const cv = JSON.parse(JSON.stringify(cvFullJson)) as {
      experiences: { start: { month: string } }[];
    };
    cv.experiences[0]!.start.month = "13";
    expect(Cv.safeParse(cv).success).toBe(false);
  });

  it("rejects a year that is not four digits", () => {
    const cv = JSON.parse(JSON.stringify(cvFullJson)) as {
      experiences: { start: { year: string } }[];
    };
    cv.experiences[0]!.start.year = "21";
    expect(Cv.safeParse(cv).success).toBe(false);
  });

  it("rejects an unknown language level", () => {
    const cv = JSON.parse(JSON.stringify(cvFullJson)) as {
      languages: { level: string }[];
    };
    cv.languages[0]!.level = "D1";
    expect(Cv.safeParse(cv).success).toBe(false);
  });

  it("exposes the documented choices", () => {
    expect(MONTHS).toHaveLength(13);
    expect(LANGUAGE_LEVELS).toContain("native");
  });
});
