import { describe, expect, it } from "vitest";

import expectations from "../../contracts/fixtures/expectations.json";
import { CATALOG_ID } from "./catalog-id";

describe("CATALOG_ID", () => {
  it("matches the catalog id shared with the Python agent", () => {
    expect(CATALOG_ID).toBe(expectations.catalogId);
  });
});
