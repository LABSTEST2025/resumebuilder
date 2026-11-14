import { describe, expect, it } from "vitest";

import { resolvePorts } from "../e2e/ports";

const BASE = { fixtures: 4010, agentA: 8210, nextA: 3110, agentB: 8211, nextB: 3111 };

describe("e2e ports", () => {
  it("shifts the base ports by E2E_PORT_OFFSET when it is set", () => {
    expect(resolvePorts({ E2E_PORT_OFFSET: "0" }, "/any")).toEqual(BASE);
    expect(resolvePorts({ E2E_PORT_OFFSET: "500" }, "/any").nextA).toBe(3610);
  });

  it("E2E_PORT_OFFSET wins over FACTORY_PORT_BASE", () => {
    expect(resolvePorts({ E2E_PORT_OFFSET: "0", FACTORY_PORT_BASE: "20100" }, "/any")).toEqual(BASE);
  });

  it("takes five consecutive ports at the start of the factory range", () => {
    expect(resolvePorts({ FACTORY_PORT_BASE: "20100", FACTORY_PORT_SPAN: "100" }, "/any")).toEqual({
      fixtures: 20100,
      agentA: 20101,
      nextA: 20102,
      agentB: 20103,
      nextB: 20104,
    });
  });

  it("derives a stable shift from the checkout directory otherwise", () => {
    const a = resolvePorts({}, "/work/a");
    expect(resolvePorts({}, "/work/a")).toEqual(a);
    const offset = a.fixtures - BASE.fixtures;
    expect(offset % 10).toBe(0);
    expect(offset).toBeGreaterThanOrEqual(0);
    expect(offset).toBeLessThan(400);
    expect(a.nextB - BASE.nextB).toBe(offset);
  });

  it("rejects invalid values", () => {
    for (const raw of ["abc", "-10", "1.5", "1000"]) {
      expect(() => resolvePorts({ E2E_PORT_OFFSET: raw }, "/any")).toThrow(/E2E_PORT_OFFSET/);
    }
    for (const raw of ["abc", "80", "65534"]) {
      expect(() => resolvePorts({ FACTORY_PORT_BASE: raw }, "/any")).toThrow(/FACTORY_PORT_BASE/);
    }
    expect(() => resolvePorts({ FACTORY_PORT_BASE: "20000", FACTORY_PORT_SPAN: "3" }, "/any")).toThrow(
      /FACTORY_PORT_SPAN/,
    );
  });
});
