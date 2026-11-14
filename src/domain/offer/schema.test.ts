import { describe, expect, it } from "vitest";

import expectations from "../../../contracts/fixtures/expectations.json";
import offerDemo from "../../../contracts/fixtures/offer-demo.json";
import { ActiveOffer, KeyPoints, MAX_OFFER_CONTENT_LENGTH } from "./schema";

const offer = {
  id: "offer-1",
  source: { kind: "url", url: offerDemo.url },
  analyzedAt: "2026-11-13T09:42:00Z",
  content: offerDemo.text,
  truncated: false,
  cvWasEmpty: false,
  keyPoints: expectations.offerDemo,
};

describe("offer schema", () => {
  it("accepts the demo key points fixture", () => {
    expect(KeyPoints.safeParse(expectations.offerDemo).success).toBe(true);
  });

  it("accepts a URL offer and a pasted-text offer", () => {
    expect(ActiveOffer.safeParse(offer).success).toBe(true);
    expect(ActiveOffer.safeParse({ ...offer, source: { kind: "text" } }).success).toBe(true);
  });

  it("rejects a non-url source and an invalid URL", () => {
    expect(ActiveOffer.safeParse({ ...offer, source: { kind: "url", url: "not a url" } }).success).toBe(
      false,
    );
    expect(ActiveOffer.safeParse({ ...offer, source: { kind: "other" } }).success).toBe(false);
  });

  it("rejects content longer than 50 000 characters", () => {
    expect(
      ActiveOffer.safeParse({
        ...offer,
        content: "x".repeat(MAX_OFFER_CONTENT_LENGTH + 1),
      }).success,
    ).toBe(false);
  });

  it("keeps nullable text fields", () => {
    const parsed = KeyPoints.parse({ ...expectations.offerDemo, jobTitle: null });
    expect(parsed.jobTitle).toBeNull();
  });
});
