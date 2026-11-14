import { describe, expect, it } from "vitest";

import expectations from "../../contracts/fixtures/expectations.json";
import { catalog } from "./catalog";

describe("A2UI catalog", () => {
  it("uses the shared catalog id and registers exactly the cards plus Column/List", () => {
    expect(catalog.id).toBe(expectations.catalogId);
    expect([...catalog.components.keys()].sort()).toEqual([
      "Column",
      "CoverageList",
      "CoverageRow",
      "List",
      "MatchCard",
      "ProposalCard",
    ]);
  });

  it("does not expose basic components that load URLs or dispatch actions", () => {
    for (const forbidden of [
      "Image",
      "Video",
      "AudioPlayer",
      "Button",
      "TextField",
      "CheckBox",
      "Text",
    ]) {
      expect(catalog.components.has(forbidden)).toBe(false);
    }
  });
});
