import "server-only";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import cvEmptyJson from "../../contracts/fixtures/cv-empty.json";
import { Cv } from "../domain/cv/schema";
import { ActiveOffer } from "../domain/offer/schema";
import {
  AnalyzeRequestSchema,
  analyzeOfferResponse,
  type AnalyzeRequest,
} from "./agent-client";

const ENV = { AGENT_URL: "http://agent.test:8123/" };
const ENV_WITHOUT_SLASH = { AGENT_URL: "http://agent.test:8123" };

const OFFER = ActiveOffer.parse({
  id: "00000000-0000-4000-8000-000000000001",
  source: { kind: "url", url: "https://exemple.fr/offre" },
  analyzedAt: "2026-11-14T09:00:00Z",
  content: "Poste : Développeur full-stack",
  truncated: false,
  cvWasEmpty: true,
  keyPoints: {
    jobTitle: "Développeur full-stack",
    company: null,
    location: null,
    contractType: null,
    missions: [],
    requiredSkills: [],
    preferredSkills: [],
    keywords: [],
    cvHighlights: [],
  },
});

const OK_BODY = JSON.stringify({ offer: OFFER });

const REQUEST: AnalyzeRequest = {
  source: { kind: "text", text: "Poste : Développeur full-stack" },
  cv: Cv.parse(cvEmptyJson),
};

const fetchMock = vi.fn<typeof fetch>();

function firstFetchCall(): Parameters<typeof fetch> {
  const call = fetchMock.mock.calls[0];
  if (call === undefined) {
    throw new Error("fetch was not called");
  }
  return call;
}

function reply(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function expectError(response: Response, status: number, code: string): Promise<void> {
  expect(response.status).toBe(status);
  await expect(response.json()).resolves.toEqual({ error: { code } });
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("AnalyzeRequestSchema", () => {
  it("accepts a URL source and a pasted-text source", () => {
    expect(
      AnalyzeRequestSchema.safeParse({
        source: { kind: "url", url: "https://exemple.fr/offre" },
        cv: REQUEST.cv,
      }).success,
    ).toBe(true);
    expect(AnalyzeRequestSchema.safeParse(REQUEST).success).toBe(true);
  });

  it("rejects an unknown source kind, an invalid URL and a missing CV", () => {
    expect(
      AnalyzeRequestSchema.safeParse({ source: { kind: "file" }, cv: REQUEST.cv }).success,
    ).toBe(false);
    expect(
      AnalyzeRequestSchema.safeParse({
        source: { kind: "url", url: "not a url" },
        cv: REQUEST.cv,
      }).success,
    ).toBe(false);
    expect(AnalyzeRequestSchema.safeParse({ source: REQUEST.source }).success).toBe(false);
  });

  it("leaves the 50 000-character pasted-text limit to the agent", () => {
    const result = AnalyzeRequestSchema.safeParse({
      source: { kind: "text", text: "x".repeat(50_001) },
      cv: REQUEST.cv,
    });

    expect(result.success).toBe(true);
  });
});

describe("analyzeOfferResponse", () => {
  it("posts to offer/analyze under AGENT_URL with a trailing slash", async () => {
    fetchMock.mockResolvedValue(reply(OK_BODY));

    await analyzeOfferResponse(REQUEST, ENV);

    const [input, init] = firstFetchCall();
    expect(String(input)).toBe("http://agent.test:8123/offer/analyze");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toEqual({ "content-type": "application/json" });
    expect(JSON.parse(String(init?.body))).toEqual(REQUEST);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("builds the same URL when AGENT_URL has no trailing slash", async () => {
    fetchMock.mockResolvedValue(reply(OK_BODY));

    await analyzeOfferResponse(REQUEST, ENV_WITHOUT_SLASH);

    const [input] = firstFetchCall();
    expect(String(input)).toBe("http://agent.test:8123/offer/analyze");
  });

  it("relays a valid 200 body unchanged", async () => {
    fetchMock.mockResolvedValue(reply(OK_BODY));

    const response = await analyzeOfferResponse(REQUEST, ENV);

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json");
    await expect(response.text()).resolves.toBe(OK_BODY);
  });

  it("relays a valid 4xx agent error with its status", async () => {
    const body = JSON.stringify({ error: { code: "url_host_not_allowed" } });
    fetchMock.mockResolvedValue(reply(body, 422));

    const response = await analyzeOfferResponse(REQUEST, ENV);

    expect(response.status).toBe(422);
    await expect(response.text()).resolves.toBe(body);
  });

  it("relays a valid 5xx agent error with its status", async () => {
    const body = JSON.stringify({ error: { code: "fetch_timeout" } });
    fetchMock.mockResolvedValue(reply(body, 504));

    const response = await analyzeOfferResponse(REQUEST, ENV);

    expect(response.status).toBe(504);
    await expect(response.text()).resolves.toBe(body);
  });

  it("maps a malformed 200 reply to model_invalid_response", async () => {
    fetchMock.mockResolvedValue(reply(JSON.stringify({ offer: { id: "incomplete" } })));

    const response = await analyzeOfferResponse(REQUEST, ENV);

    await expectError(response, 502, "model_invalid_response");
  });

  it("maps a non-JSON 200 reply to model_invalid_response", async () => {
    fetchMock.mockResolvedValue(reply("<html>oops</html>"));

    const response = await analyzeOfferResponse(REQUEST, ENV);

    await expectError(response, 502, "model_invalid_response");
  });

  it("maps a malformed agent error body to model_invalid_response", async () => {
    fetchMock.mockResolvedValue(reply(JSON.stringify({ error: { code: "unknown" } }), 422));

    const response = await analyzeOfferResponse(REQUEST, ENV);

    await expectError(response, 502, "model_invalid_response");
  });

  it("maps a rejected fetch to agent_unreachable", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));

    const response = await analyzeOfferResponse(REQUEST, ENV);

    await expectError(response, 502, "agent_unreachable");
  });

  it("maps a timeout rejection to agent_unreachable", async () => {
    fetchMock.mockRejectedValue(new DOMException("The operation timed out.", "TimeoutError"));

    const response = await analyzeOfferResponse(REQUEST, ENV);

    await expectError(response, 502, "agent_unreachable");
  });

  it("aborts the agent call after 75 seconds", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_input, init) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(init.signal?.reason);
          });
        }),
    );

    const pending = analyzeOfferResponse(REQUEST, ENV);
    await vi.advanceTimersByTimeAsync(74_999);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1);
    const response = await pending;

    await expectError(response, 502, "agent_unreachable");
  });
});