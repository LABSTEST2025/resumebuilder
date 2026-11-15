import { describe, expect, it, vi } from "vitest";

import cvFull from "../../../../../contracts/fixtures/cv-full.json";

vi.mock("@/server/agent-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/agent-client")>();
  return {
    ...actual,
    analyzeOfferResponse: vi.fn(async () => Response.json({ offer: { id: "offer-1" } })),
  };
});

import { analyzeOfferResponse } from "@/server/agent-client";

import { POST } from "./route";

const ENDPOINT = "http://localhost/api/offer/analyze";
const BODY = JSON.stringify({ source: { kind: "text", text: "Poste test" }, cv: cvFull });

function request(headers: Record<string, string>): Request {
  return new Request(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: BODY,
  });
}

describe("POST /api/offer/analyze", () => {
  it("rejects a foreign Host with 403 before reaching the agent (finding #110)", async () => {
    const response = await POST(
      request({
        host: "attacker.example:3000",
        origin: "http://attacker.example:3000",
        "sec-fetch-site": "same-origin",
      }),
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: { code: "forbidden" } });
    expect(analyzeOfferResponse).not.toHaveBeenCalled();
  });

  it("accepts a loopback Host with the matching Origin", async () => {
    const response = await POST(
      request({ host: "127.0.0.1:3000", origin: "http://127.0.0.1:3000" }),
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ offer: { id: "offer-1" } });
    expect(analyzeOfferResponse).toHaveBeenCalledTimes(1);
  });
});
