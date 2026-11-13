import { describe, expect, it } from "vitest";

import cvEmptyJson from "../../../contracts/fixtures/cv-empty.json";
import {
  formatDateRange,
  formatLanguageLevel,
  formatLink,
  formatMonthYear,
  pdfFileName,
  withoutProtocol,
} from "./format";
import { Cv } from "./schema";

describe("date formats", () => {
  it("formats a complete date as MM/AAAA", () => {
    expect(formatMonthYear({ month: "03", year: "2022" })).toBe("03/2022");
  });

  it("hides partial dates", () => {
    expect(formatMonthYear({ month: "03", year: "" })).toBe("");
    expect(formatMonthYear({ month: "", year: "2022" })).toBe("");
  });

  it("uses an en dash and supports 'en cours'", () => {
    expect(formatDateRange({ month: "03", year: "2022" }, { month: "", year: "" }, true)).toBe(
      "03/2022 – en cours",
    );
    expect(formatDateRange({ month: "09", year: "2019" }, { month: "02", year: "2022" }, false)).toBe(
      "09/2019 – 02/2022",
    );
  });

  it("keeps a single date when the other one is missing", () => {
    expect(formatDateRange({ month: "09", year: "2019" }, { month: "", year: "" }, false)).toBe(
      "09/2019",
    );
    expect(formatDateRange({ month: "", year: "" }, { month: "02", year: "2022" }, false)).toBe(
      "02/2022",
    );
    expect(formatDateRange({ month: "03", year: "2022" }, { month: "", year: "" }, true)).toBe(
      "03/2022 – en cours",
    );
  });
});

describe("link formats", () => {
  it("removes the scheme", () => {
    expect(withoutProtocol("https://www.linkedin.com/in/camille")).toBe(
      "www.linkedin.com/in/camille",
    );
    expect(withoutProtocol("http://example.com")).toBe("example.com");
    expect(withoutProtocol(" example.com ")).toBe("example.com");
  });

  it("formats label and address without an orphan separator", () => {
    expect(formatLink({ label: "LinkedIn", url: "https://www.linkedin.com/in/camille" })).toBe(
      "LinkedIn : www.linkedin.com/in/camille",
    );
    expect(formatLink({ label: "", url: "https://example.com" })).toBe("example.com");
    expect(formatLink({ label: "GitHub", url: "" })).toBe("GitHub");
    expect(formatLink({ label: " ", url: " " })).toBe("");
  });
});

describe("language level", () => {
  it("maps the closed set to French labels", () => {
    expect(formatLanguageLevel("native")).toBe("Langue maternelle");
    expect(formatLanguageLevel("C1")).toBe("C1");
    expect(formatLanguageLevel("")).toBe("");
  });
});

describe("pdfFileName", () => {
  it("keeps accents, replaces spaces and removes unsafe characters", () => {
    expect(pdfFileName({ personal: { ...Cv.parse(cvEmptyJson).personal, fullName: "Camille Martin" } })).toBe(
      "CV-Camille-Martin.pdf",
    );
    expect(
      pdfFileName({
        personal: { ...Cv.parse(cvEmptyJson).personal, fullName: "Élodie O'Connor #1" },
      }),
    ).toBe("CV-Élodie-OConnor-1.pdf");
  });

  it("collapses whitespace and trims dashes", () => {
    expect(
      pdfFileName({
        personal: { ...Cv.parse(cvEmptyJson).personal, fullName: "  Jean   Paul  " },
      }),
    ).toBe("CV-Jean-Paul.pdf");
  });

  it("falls back to CV.pdf when the name is empty or only unsafe characters", () => {
    expect(pdfFileName({ personal: Cv.parse(cvEmptyJson).personal })).toBe("CV.pdf");
    expect(
      pdfFileName({
        personal: { ...Cv.parse(cvEmptyJson).personal, fullName: "***" },
      }),
    ).toBe("CV.pdf");
  });
});
