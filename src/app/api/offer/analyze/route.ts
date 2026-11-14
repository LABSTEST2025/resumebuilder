import { AnalyzeRequestSchema, analyzeOfferResponse } from "@/server/agent-client";
import { handleJsonPost } from "@/server/http/json-route";

export const POST = handleJsonPost({
  schema: AnalyzeRequestSchema,
  maxBytes: 1_500_000,
  failureCode: "agent_unreachable",
  handle: analyzeOfferResponse,
});