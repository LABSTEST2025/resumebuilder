import { describe, expect, it } from "vitest";

import { SCHEMA_VERSION } from "./schema-version";

describe("persisted envelope contract", () => {
  it("uses schema version 1", () => {
    expect(SCHEMA_VERSION).toBe(1);
  });
});
