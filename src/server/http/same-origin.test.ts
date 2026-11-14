// @vitest-environment node
import "server-only";

import {
  createCopilotEndpoint,
  type CopilotRuntimeLike,
} from "@copilotkit/runtime/v2";
import { describe, expect, it, vi } from "vitest";

import { SAME_ORIGIN_CORS, SAME_ORIGIN_HOOKS, guardSameOriginRequest } from "./same-origin";

const ORIGIN = "http://127.0.0.1:3000";
const HOST = "127.0.0.1:3000";
const RUN_URL = `${ORIGIN}/api/copilotkit/agent/default/run`;

function request(
  url: string,
  init: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Request {
  return new Request(url, init);
}

function localHeaders(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    host: HOST,
    origin: ORIGIN,
    "sec-fetch-site": "same-origin",
    "content-type": "application/json",
    ...overrides,
  };
}

/** Builds the real CopilotKit endpoint with the production guard and a fake runtime. */
function endpoint() {
  const clone = vi.fn(() => ({}));
  const capture = vi.fn(async () => undefined);
  const runtime = {
    agents: { default: { clone } },
    telemetry: { capture },
  } as unknown as CopilotRuntimeLike;

  const app = createCopilotEndpoint({
    runtime,
    basePath: "/api/copilotkit",
    cors: SAME_ORIGIN_CORS,
    hooks: SAME_ORIGIN_HOOKS,
  });
  return { app, clone };
}

describe("guardSameOriginRequest", () => {
  it("accepts a same-origin JSON POST", () => {
    expect(() =>
      guardSameOriginRequest({
        request: request(RUN_URL, { method: "POST", headers: localHeaders(), body: "{}" }),
      }),
    ).not.toThrow();
  });

  it("compares Origin with the Host header when Next normalizes request.url to localhost", () => {
    expect(() =>
      guardSameOriginRequest({
        request: request("http://localhost:3000/api/copilotkit/agent/default/run", {
          method: "POST",
          headers: localHeaders(),
          body: "{}",
        }),
      }),
    ).not.toThrow();
  });

  it("accepts a same-origin navigation (Sec-Fetch-Site: none) and a GET without Origin", () => {
    expect(() =>
      guardSameOriginRequest({
        request: request(ORIGIN, { headers: { host: HOST, "sec-fetch-site": "none" } }),
      }),
    ).not.toThrow();
  });

  it("rejects a foreign Origin", () => {
    const blocked = request(RUN_URL, {
      method: "POST",
      headers: localHeaders({ origin: "https://evil.example" }),
      body: "{}",
    });

    expect(() => guardSameOriginRequest({ request: blocked })).toThrow(Response);
  });

  it("rejects a cross-site Sec-Fetch-Site even without an Origin header", () => {
    const blocked = request(RUN_URL, {
      method: "POST",
      headers: localHeaders({ origin: "", "sec-fetch-site": "cross-site" }),
      body: "{}",
    });

    expect(() => guardSameOriginRequest({ request: blocked })).toThrow(Response);
  });

  it("rejects a DNS-rebinding Host", () => {
    const blocked = request("http://evil.example/api/copilotkit/agent/default/run", {
      method: "POST",
      headers: localHeaders({ host: "evil.example" }),
      body: "{}",
    });

    expect(() => guardSameOriginRequest({ request: blocked })).toThrow(Response);
  });

  it("rejects a text/plain POST", () => {
    const blocked = request(RUN_URL, {
      method: "POST",
      headers: localHeaders({ "content-type": "text/plain" }),
      body: "{}",
    });

    expect(() => guardSameOriginRequest({ request: blocked })).toThrow(Response);
  });
});

describe("CopilotKit endpoint guard", () => {
  it("returns 403 for a foreign-origin POST and never reaches the agent", async () => {
    const { app, clone } = endpoint();

    const response = await app.request(RUN_URL, {
      method: "POST",
      headers: localHeaders({ origin: "https://evil.example", "sec-fetch-site": "cross-site" }),
      body: "{}",
    });

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: { code: "forbidden" } });
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
    expect(clone).not.toHaveBeenCalled();
  });

  it("returns 403 for a simple text/plain POST", async () => {
    const { app, clone } = endpoint();

    const response = await app.request(RUN_URL, {
      method: "POST",
      headers: localHeaders({ "content-type": "text/plain" }),
      body: "{}",
    });

    expect(response.status).toBe(403);
    expect(clone).not.toHaveBeenCalled();
  });

  it("emits no Access-Control-Allow-Origin on a foreign preflight", async () => {
    const { app } = endpoint();

    const response = await app.request(RUN_URL, {
      method: "OPTIONS",
      headers: {
        host: HOST,
        origin: "https://evil.example",
        "access-control-request-method": "POST",
      },
    });

    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("lets a same-origin JSON POST through to the runtime", async () => {
    const { app, clone } = endpoint();

    const response = await app.request(RUN_URL, {
      method: "POST",
      headers: localHeaders(),
      body: "{not json",
    });

    // The guard is past: the runtime rejects the malformed run body itself.
    expect(response.status).toBe(400);
    expect(clone).toHaveBeenCalledTimes(1);
    expect(response.headers.get("access-control-allow-origin")).toBeNull();
  });
});
