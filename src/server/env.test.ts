import "server-only";

import { afterEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_AGENT_URL, parseEnv } from "./env";

describe("parseEnv", () => {
  it("defaults AGENT_URL to the local agent", () => {
    expect(DEFAULT_AGENT_URL).toBe("http://127.0.0.1:8123/");
    expect(parseEnv({})).toEqual({ AGENT_URL: "http://127.0.0.1:8123/" });
  });

  it("keeps a configured URL with or without a trailing slash", () => {
    expect(parseEnv({ AGENT_URL: "http://127.0.0.1:9000/" })).toEqual({
      AGENT_URL: "http://127.0.0.1:9000/",
    });
    expect(parseEnv({ AGENT_URL: "http://127.0.0.1:9000" })).toEqual({
      AGENT_URL: "http://127.0.0.1:9000",
    });
  });

  it("falls back to the default when AGENT_URL is blank", () => {
    expect(parseEnv({ AGENT_URL: "" })).toEqual({ AGENT_URL: DEFAULT_AGENT_URL });
    expect(parseEnv({ AGENT_URL: "   " })).toEqual({ AGENT_URL: DEFAULT_AGENT_URL });
  });

  it("trims surrounding whitespace", () => {
    expect(parseEnv({ AGENT_URL: "  http://agent.test:8123/  " })).toEqual({
      AGENT_URL: "http://agent.test:8123/",
    });
  });
});

describe("getEnv", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("reads AGENT_URL from process.env and memoizes it", async () => {
    vi.resetModules();
    vi.stubEnv("AGENT_URL", "http://127.0.0.1:9001/");

    const { getEnv } = await import("./env");
    const first = getEnv();
    expect(first.AGENT_URL).toBe("http://127.0.0.1:9001/");

    vi.stubEnv("AGENT_URL", "http://127.0.0.1:9002/");
    expect(getEnv()).toBe(first);
  });

  it("uses the default when AGENT_URL is blank", async () => {
    vi.resetModules();
    vi.stubEnv("AGENT_URL", "");

    const { getEnv } = await import("./env");
    expect(getEnv()).toEqual({ AGENT_URL: DEFAULT_AGENT_URL });
  });
});