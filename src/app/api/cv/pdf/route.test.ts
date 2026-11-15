import { describe, expect, it, vi } from "vitest";

import cvFull from "../../../../../contracts/fixtures/cv-full.json";

vi.mock("@/server/pdf/render-cv-pdf", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/pdf/render-cv-pdf")>();
  return {
    ...actual,
    pdfResponse: vi.fn(
      async () =>
        new Response("%PDF-1.7", {
          status: 200,
          headers: { "content-type": "application/pdf" },
        }),
    ),
  };
});

import { pdfResponse } from "@/server/pdf/render-cv-pdf";

import { POST } from "./route";

function request(body: string, contentType = "application/json", headers = {}): Request {
  return new Request("http://localhost/api/cv/pdf", {
    method: "POST",
    headers: { "content-type": contentType, ...headers },
    body,
  });
}

describe("POST /api/cv/pdf", () => {
  it("rejects a non-JSON content type with 415 (json-route)", async () => {
    const response = await POST(request("{}", "text/plain"));

    expect(response.status).toBe(415);
    expect(await response.json()).toEqual({ error: { code: "invalid_request" } });
  });

  it("rejects a foreign Host with 403 before rendering (finding #110)", async () => {
    const response = await POST(
      request(JSON.stringify({ cv: cvFull }), "application/json", {
        host: "attacker.example:3000",
        origin: "http://attacker.example:3000",
        "sec-fetch-site": "same-origin",
      }),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: { code: "forbidden" } });
    expect(pdfResponse).not.toHaveBeenCalled();
  });

  it("accepts a loopback Host with the matching Origin", async () => {
    const response = await POST(
      request(JSON.stringify({ cv: cvFull }), "application/json", {
        host: "127.0.0.1:3000",
        origin: "http://127.0.0.1:3000",
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(pdfResponse).toHaveBeenCalledTimes(1);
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
