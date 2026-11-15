import { z } from "zod";

/** Maximum length of the offer content kept in the active offer (NFR5). */
export const MAX_OFFER_CONTENT_LENGTH = 50_000;

/** Protocols accepted for a clickable offer source (finding #90). */
const HTTP_PROTOCOLS = new Set(["http:", "https:"]);

/**
 * `z.string().url()` accepts any scheme `new URL()` can parse, including
 * `javascript:`. The source link is rendered as an anchor, so only http(s) is
 * allowed here, mirroring the Python agent validator (finding #90).
 */
function isHttpUrl(value: string): boolean {
  try {
    return HTTP_PROTOCOLS.has(new URL(value).protocol);
  } catch {
    return false;
  }
}

const OfferSourceUrl = z.string().url().refine(isHttpUrl, {
  message: "Offer source URL must use http or https",
});

export const KeyPoints = z.object({
  jobTitle: z.string().nullable(),
  company: z.string().nullable(),
  location: z.string().nullable(),
  contractType: z.string().nullable(),
  missions: z.array(z.string()),
  requiredSkills: z.array(z.string()),
  preferredSkills: z.array(z.string()),
  keywords: z.array(z.string()),
  cvHighlights: z.array(z.string()),
});

export type KeyPoints = z.infer<typeof KeyPoints>;

export const OfferSource = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("url"), url: OfferSourceUrl }),
  z.object({ kind: z.literal("text") }),
]);

export type OfferSource = z.infer<typeof OfferSource>;

export const ActiveOffer = z.object({
  id: z.string(),
  source: OfferSource,
  /** ISO 8601 UTC timestamp (`…Z`), set by the agent. */
  analyzedAt: z.string().datetime(),
  content: z.string().max(MAX_OFFER_CONTENT_LENGTH),
  truncated: z.boolean(),
  cvWasEmpty: z.boolean(),
  keyPoints: KeyPoints,
});

export type ActiveOffer = z.infer<typeof ActiveOffer>;

/** 200 body of `POST /offer/analyze` (architecture §4.4). */
export const AnalyzeOk = z.object({ offer: ActiveOffer });

export type AnalyzeOk = z.infer<typeof AnalyzeOk>;

/**
 * Stable error codes shared by the agent, Next and the browser (architecture
 * §4.4). The French display strings live in `messages.ts`.
 */
export const OFFER_ERROR_CODES = [
  "invalid_request",
  "url_scheme_not_allowed",
  "url_host_not_allowed",
  "fetch_unreachable",
  "fetch_timeout",
  "fetch_too_large",
  "fetch_empty",
  "text_empty",
  "text_too_long",
  "model_not_configured",
  "model_unreachable",
  "model_invalid_response",
  "agent_unreachable",
] as const;

export type OfferErrorCode = (typeof OFFER_ERROR_CODES)[number];
