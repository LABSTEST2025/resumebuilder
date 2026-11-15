import "server-only";

import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { errorResponse, handleJsonPost, readJsonBody } from "./json-route";

const ENDPOINT = "http://localhost/api/test";
const MAX_BYTES = 64;
const Payload = z.object({ name: z.string() });
const INVALID_REQUEST = { error: { code: "invalid_request" } };

function jsonRequest(body: string, headers: Record<string, string> = {}): Request {
  return new Request(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
}

describe("errorResponse", () => {
  it("returns the error code with the requested status", async () => {
    const response = errorResponse("invalid_request", 400);

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual(INVALID_REQUEST);
  });
});

describe("readJsonBody", () => {
  it("rejects a request without a content type (415)", async () => {
    const request = new Request(ENDPOINT, { method: "POST", body: "{}" });

    const result = await readJsonBody(request, Payload, MAX_BYTES);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(415);
      await expect(result.response.json()).resolves.toEqual(INVALID_REQUEST);
    }
  });

  it("rejects a request without any content type header (415)", async () => {
    const request = new Request(ENDPOINT);

    const result = await readJsonBody(request, Payload, MAX_BYTES);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(415);
    }
  });

  it("rejects a request without a Content-Type header (415)", async () => {
    const result = await readJsonBody(
      new Request(ENDPOINT, { method: "POST" }),
      Payload,
      MAX_BYTES,
    );

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(415);
    }
  });

  it("rejects a non-JSON content type (415)", async () => {
    const request = new Request(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "{}",
    });

    const result = await readJsonBody(request, Payload, MAX_BYTES);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(415);
    }
  });

  it("accepts a JSON content type with parameters", async () => {
    const request = jsonRequest('{"name":"Camille"}', {
      "content-type": "application/json; charset=utf-8",
    });

    const result = await readJsonBody(request, Payload, MAX_BYTES);

    expect(result).toEqual({ ok: true, data: { name: "Camille" } });
  });

  it("rejects a body announced as too large (413)", async () => {
    const request = jsonRequest("{}", { "content-length": String(MAX_BYTES + 1) });

    const result = await readJsonBody(request, Payload, MAX_BYTES);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(413);
      await expect(result.response.json()).resolves.toEqual(INVALID_REQUEST);
    }
  });

  it("ignores an invalid Content-Length header", async () => {
    const request = jsonRequest('{"name":"Camille"}', { "content-length": "many" });

    const result = await readJsonBody(request, Payload, MAX_BYTES);

    expect(result).toEqual({ ok: true, data: { name: "Camille" } });
  });

  it("rejects a request without a body (400)", async () => {
    const request = new Request(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
    });

    const result = await readJsonBody(request, Payload, MAX_BYTES);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(400);
    }
  });

  it("rejects a streamed body that grows past the limit (413)", async () => {
    const request = jsonRequest(JSON.stringify({ name: "x".repeat(MAX_BYTES) }));

    const result = await readJsonBody(request, Payload, MAX_BYTES);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(413);
    }
  });

  it("rejects an unreadable JSON body (400)", async () => {
    const result = await readJsonBody(jsonRequest("{not json"), Payload, MAX_BYTES);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(400);
      await expect(result.response.json()).resolves.toEqual(INVALID_REQUEST);
    }
  });

  it("rejects an empty body (400)", async () => {
    const result = await readJsonBody(jsonRequest(""), Payload, MAX_BYTES);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(400);
    }
  });

  it("rejects a payload that fails the Zod schema (400 invalid_request)", async () => {
    const result = await readJsonBody(jsonRequest('{"name":42}'), Payload, MAX_BYTES);

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.response.status).toBe(400);
      await expect(result.response.json()).resolves.toEqual(INVALID_REQUEST);
    }
  });

  it("returns the parsed data for a valid body", async () => {
    const result = await readJsonBody(
      jsonRequest('{"name":"Camille"}'),
      Payload,
      MAX_BYTES,
    );

    expect(result).toEqual({ ok: true, data: { name: "Camille" } });
  });
});

describe("handleJsonPost", () => {
  it("passes the validated data to the handler and returns its response", async () => {
    const handle = vi.fn(async (data: { name: string }) => Response.json({ hello: data.name }));
    const post = handleJsonPost({
      schema: Payload,
      maxBytes: MAX_BYTES,
      failureCode: "agent_unreachable",
      handle,
    });

    const response = await post(jsonRequest('{"name":"Camille"}'));

    expect(handle).toHaveBeenCalledWith({ name: "Camille" });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ hello: "Camille" });
  });

  it("rejects a foreign Host with 403 before reading the body (findings #69, #73, #110)", async () => {
    const handle = vi.fn(async () => Response.json({ unreachable: true }));
    const post = handleJsonPost({
      schema: Payload,
      maxBytes: MAX_BYTES,
      failureCode: "agent_unreachable",
      handle,
    });

    const response = await post(
      jsonRequest('{"name":"Camille"}', {
        host: "attacker.example:3000",
        origin: "http://attacker.example:3000",
        "sec-fetch-site": "same-origin",
      }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: { code: "forbidden" } });
    expect(handle).not.toHaveBeenCalled();
  });

  it("rejects a foreign Origin even with a loopback Host", async () => {
    const post = handleJsonPost({
      schema: Payload,
      maxBytes: MAX_BYTES,
      failureCode: "agent_unreachable",
      handle: async () => Response.json({ unreachable: true }),
    });

    const response = await post(
      jsonRequest('{"name":"Camille"}', {
        host: "127.0.0.1:3000",
        origin: "http://evil.example",
      }),
    );

    expect(response.status).toBe(403);
  });

  it("accepts a loopback Host with the matching Origin", async () => {
    const post = handleJsonPost({
      schema: Payload,
      maxBytes: MAX_BYTES,
      failureCode: "agent_unreachable",
      handle: async (data) => Response.json({ hello: data.name }),
    });

    const response = await post(
      jsonRequest('{"name":"Camille"}', {
        host: "127.0.0.1:3000",
        origin: "http://127.0.0.1:3000",
      }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ hello: "Camille" });
  });

  it("returns the validation error without calling the handler", async () => {
    const handle = vi.fn(async () => Response.json({ unreachable: true }));
    const post = handleJsonPost({
      schema: Payload,
      maxBytes: MAX_BYTES,
      failureCode: "agent_unreachable",
      handle,
    });

    const response = await post(
      new Request(ENDPOINT, { method: "POST", body: "not json" }),
    );

    expect(response.status).toBe(415);
    expect(handle).not.toHaveBeenCalled();
  });

  it("returns 500 with the failure code when the handler throws", async () => {
    const post = handleJsonPost({
      schema: Payload,
      maxBytes: MAX_BYTES,
      failureCode: "agent_unreachable",
      handle: async () => {
        throw new Error("boom");
      },
    });

    const response = await post(jsonRequest('{"name":"Camille"}'));

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: { code: "agent_unreachable" },
    });
  });
});