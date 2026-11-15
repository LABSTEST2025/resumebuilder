import { describe, expect, it } from "vitest";

import { POST } from "./route";

const ENDPOINT = "http://localhost/api/offer/analyze";
/** Must match `maxBytes` of the route (architecture §4.4). */
const MAX_BYTES = 1_500_000;

function postBody(body: string): Promise<Response> {
  return POST(
    new Request(ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    }),
  );
}

describe("POST /api/offer/analyze", () => {
  it("rejects a body above the bound before calling the agent", async () => {
    const response = await postBody("x".repeat(MAX_BYTES + 1));

    expect(response.status).toBe(413);
    await expect(response.json()).resolves.toEqual({
      error: { code: "invalid_request" },
    });
  });
});
