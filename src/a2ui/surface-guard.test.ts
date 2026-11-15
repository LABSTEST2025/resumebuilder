import { describe, expect, it } from "vitest";

import { CATALOG_ID } from "./catalog-id";
import { isAllowedA2uiActivityContent } from "./surface-guard";

const BASIC_V1_CATALOG_ID =
  "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";
const SURFACE_ID = "surface-1";

function content(
  createSurface: Record<string, unknown>,
  version: string | undefined = "v0.9",
): unknown {
  const create = { surfaceId: SURFACE_ID, catalogId: CATALOG_ID, ...createSurface };
  return {
    a2ui_operations: [
      { ...(version === undefined ? {} : { version }), createSurface: create },
      { version: "v0.9", updateComponents: { surfaceId: SURFACE_ID, components: [] } },
    ],
  };
}

describe("isAllowedA2uiActivityContent", () => {
  it("accepts a v0.9 surface in the application catalog", () => {
    expect(isAllowedA2uiActivityContent(content({}))).toBe(true);
  });

  it("rejects a surface naming the basic v1.0 catalog (finding #103)", () => {
    expect(
      isAllowedA2uiActivityContent(
        content({ catalogId: BASIC_V1_CATALOG_ID }, "1.0"),
      ),
    ).toBe(false);
  });

  it("rejects a v1.0 surface even when it claims the application catalog", () => {
    expect(isAllowedA2uiActivityContent(content({}, "1.0"))).toBe(false);
  });

  it("rejects a createSurface without an explicit v0.9 version", () => {
    expect(
      isAllowedA2uiActivityContent({
        a2ui_operations: [
          { createSurface: { surfaceId: SURFACE_ID, catalogId: CATALOG_ID } },
          {
            version: "v0.9",
            updateComponents: { surfaceId: SURFACE_ID, components: [] },
          },
        ],
      }),
    ).toBe(false);
  });

  it("rejects the basic v1.0 catalog even under a v0.9 envelope", () => {
    expect(
      isAllowedA2uiActivityContent(content({ catalogId: BASIC_V1_CATALOG_ID }, "v0.9")),
    ).toBe(false);
  });

  it("rejects content without operations or without a createSurface", () => {
    expect(isAllowedA2uiActivityContent(null)).toBe(false);
    expect(isAllowedA2uiActivityContent({})).toBe(false);
    expect(isAllowedA2uiActivityContent({ a2ui_operations: [] })).toBe(false);
    expect(
      isAllowedA2uiActivityContent({
        a2ui_operations: [
          { version: "v0.9", updateComponents: { surfaceId: SURFACE_ID, components: [] } },
        ],
      }),
    ).toBe(false);
  });
});
