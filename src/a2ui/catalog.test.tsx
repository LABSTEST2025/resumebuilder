import { describe, expect, it } from "vitest";

import expectations from "../../contracts/fixtures/expectations.json";
import { catalog } from "./catalog";

describe("A2UI catalog", () => {
  it("uses the shared catalog id and registers the four cards", () => {
    expect(catalog.id).toBe(expectations.catalogId);
    for (const name of ["MatchCard", "CoverageList", "CoverageRow", "ProposalCard"]) {
      expect(catalog.components.has(name)).toBe(true);
    }
  });
});
