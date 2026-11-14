import { describe, expect, it } from "vitest";

import { POST } from "./route";

function request(body: string, contentType = "application/json"): Request {
  return new Request("http://localhost/api/cv/pdf", {
    method: "POST",
    headers: { "content-type": contentType },
    body,
  });
}

describe("POST /api/cv/pdf", () => {
  it("rejects a non-JSON content type with 415 (json-route)", async () => {
    const response = await POST(request("{}", "text/plain"));

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({ error: { code: "invalid_request" } });
  });

  it("rejects unreadable JSON with 400 (json-route)", async () => {
    const response = await POST(request("{"));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: "invalid_request" } });
  });

  it("rejects a body that does not match { cv } with 400 (json-route)", async () => {
    const response = await POST(request(JSON.stringify({ cv: {} })));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: { code: "invalid_request" } });
  });
});
