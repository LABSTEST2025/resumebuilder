import { z } from "zod";

import type { Cv } from "../../domain/cv/schema";
import {
  ActiveOffer,
  OFFER_ERROR_CODES,
  type OfferErrorCode,
} from "../../domain/offer/schema";

/** Source sent to the Next route, mirroring architecture §4.4. */
export type OfferAnalysisSource =
  | { kind: "url"; url: string }
  | { kind: "text"; text: string };

export type OfferAnalysisResult =
  | { ok: true; offer: ActiveOffer }
  | { ok: false; error: OfferErrorCode };

const ErrorBody = z.object({
  error: z.object({ code: z.enum(OFFER_ERROR_CODES) }),
});

function offerFromBody(body: unknown): unknown {
  if (typeof body !== "object" || body === null || !("offer" in body)) {
    return undefined;
  }
  return (body as { offer?: unknown }).offer;
}

/**
 * Calls the only endpoint the Offer feature is allowed to use (architecture
 * §3.1). The browser never fetches the offer URL itself, and it trusts the
 * stable error code only (architecture §4.4).
 *
 * A network failure maps to `agent_unreachable`; a 2xx body that is not a
 * valid offer maps to `model_invalid_response`; an error body without a known
 * code maps to `agent_unreachable` rather than exposing it.
 */
export async function analyzeOffer(
  source: OfferAnalysisSource,
  cv: Cv,
  fetchImpl: typeof fetch = fetch,
): Promise<OfferAnalysisResult> {
  let response: Response;
  try {
    response = await fetchImpl("/api/offer/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ source, cv }),
    });
  } catch {
    return { ok: false, error: "agent_unreachable" };
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (response.ok) {
    const offer = ActiveOffer.safeParse(offerFromBody(body));
    return offer.success
      ? { ok: true, offer: offer.data }
      : { ok: false, error: "model_invalid_response" };
  }

  const error = ErrorBody.safeParse(body);
  return {
    ok: false,
    error: error.success ? error.data.error.code : "agent_unreachable",
  };
}