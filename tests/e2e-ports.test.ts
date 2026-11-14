import { describe, expect, it } from "vitest";

import { portOffset } from "../e2e/ports";

describe("e2e port offset", () => {
  it("uses E2E_PORT_OFFSET when it is set", () => {
    expect(portOffset({ E2E_PORT_OFFSET: "0" }, "/any")).toBe(0);
    expect(portOffset({ E2E_PORT_OFFSET: "500" }, "/any")).toBe(500);
  });

  it("derives a stable multiple of 10 from the checkout directory otherwise", () => {
    const a = portOffset({}, "/work/a");
    expect(portOffset({}, "/work/a")).toBe(a);
    expect(a % 10).toBe(0);
    expect(a).toBeGreaterThanOrEqual(0);
    expect(a).toBeLessThan(400);
  });

  it("rejects an invalid offset", () => {
    for (const raw of ["abc", "-10", "1.5", "1000"]) {
      expect(() => portOffset({ E2E_PORT_OFFSET: raw }, "/any")).toThrow(/E2E_PORT_OFFSET/);
    }
  });
});
