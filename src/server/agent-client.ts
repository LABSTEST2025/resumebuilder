import "server-only";

// Go through the repository facade (`zod/index.ts`) exactly like `src/domain`:
// mixing it with the `"zod"` package entry gives two type identities and makes
// TypeScript exhaust its heap when a domain schema is nested in `z.object`.
import { z } from "../../zod";
import { Cv } from "../domain/cv/schema";
import { ActiveOffer, OFFER_ERROR_CODES } from "../domain/offer/schema";
import { getEnv, type ServerEnv } from "./env";
import { errorResponse } from "./http/json-route";

/** Next waits for the agent's 20 s page fetch plus the model call (architecture §4.4). */
const ANALYZE_TIMEOUT_MS = 75_000;

const AGENT_UNREACHABLE = "agent_unreachable";
const MODEL_INVALID_RESPONSE = "model_invalid_response";

/**
 * Body of `POST /api/offer/analyze` (architecture §4.4). The agent validates
 * the same shape; Next keeps the exact same contract (architecture §4.5).
 */
export const AnalyzeRequestSchema = z.object({
  source: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("url"), url: z.string().url() }),
    z.object({ kind: z.literal("text"), text: z.string() }),
  ]),
  cv: Cv,
});

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

/** 200 body relayed to the browser once it is proven to be a valid offer. */
const AnalyzeOkSchema = z.object({ offer: ActiveOffer });

/** 4xx/5xx body relayed to the browser; the front only trusts the code. */
const AnalyzeErrorSchema = z.object({
  error: z.object({ code: z.enum(OFFER_ERROR_CODES) }),
});

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function relayAgentResponse(status: number, body: string): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "application/json" },
  });
}

/**
 * Calls `POST {AGENT_URL}/offer/analyze` and relays the agent response
 * unchanged after Zod validation: the browser trusts the `code` only.
 *
 * - network error or 75 s timeout ⇒ 502 `agent_unreachable`;
 * - body that does not match the contract ⇒ 502 `model_invalid_response`;
 * - valid 2xx/4xx/5xx ⇒ raw agent body with the agent status.
 */
export async function analyzeOfferResponse(
  request: AnalyzeRequest,
  env: ServerEnv = getEnv(),
): Promise<Response> {
  let agentResponse: Response;
  let body: string;
  try {
    agentResponse = await fetch(new URL("offer/analyze", env.AGENT_URL), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(ANALYZE_TIMEOUT_MS),
    });
    body = await agentResponse.text();
  } catch {
    return errorResponse(AGENT_UNREACHABLE, 502);
  }

  const schema = agentResponse.ok ? AnalyzeOkSchema : AnalyzeErrorSchema;
  if (!schema.safeParse(parseJson(body)).success) {
    return errorResponse(MODEL_INVALID_RESPONSE, 502);
  }

  return relayAgentResponse(agentResponse.status, body);
}