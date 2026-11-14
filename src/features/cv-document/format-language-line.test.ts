import { describe, expect, it } from "vitest";

import { formatLanguage, formatLanguageLine } from "./format-language-line";

describe("formatLanguageLine", () => {
  it("uses the document label « langue maternelle » (UX §4.1.3)", () => {
    expect(formatLanguage({ id: "1", language: "Français", level: "native" })).toBe(
      "Français (langue maternelle)",
    );
  });

  it("joins languages with commas and renders the level only when set", () => {
    expect(
      formatLanguageLine([
        { id: "1", language: "Français", level: "native" },
        { id: "2", language: "Anglais", level: "C1" },
        { id: "3", language: "Espagnol", level: "" },
      ]),
    ).toBe("Français (langue maternelle), Anglais (C1), Espagnol");
  });

  it("omits blank entries and returns an empty line for a blank list", () => {
    expect(
      formatLanguageLine([
        { id: "1", language: "  ", level: "" },
        { id: "2", language: "", level: "B2" },
        { id: "3", language: "  ", level: "" },
      ]),
    ).toBe("B2");
    expect(formatLanguageLine([{ id: "1", language: "", level: "" }])).toBe("");
  });
});
