import type { OfferErrorMessage } from "../../domain/offer/messages";
import { offerErrorMessage } from "../../domain/offer/messages";

/**
 * Chat failures mapped from the AG-UI `RUN_ERROR.message` (architecture §4.8).
 * The agent raises `AppError(code)` so the message is exactly a stable code;
 * anything else (including a runtime HTTP failure) is an unreachable agent.
 */
export type AssistantErrorCode = "model_not_configured" | "model_unreachable" | "agent_unreachable";

/**
 * Maps the error message of a run to the one code the panel displays. A
 * provider failure (`model_unreachable`) and a runtime failure both mean the
 * assistant cannot answer, hence the same UX §6.3 text; only a missing model
 * configuration has its dedicated message (NFR3).
 */
export function mapRunErrorMessage(message: string | null | undefined): AssistantErrorCode {
  const code = message?.trim();
  if (code === "model_not_configured") {
    return "model_not_configured";
  }
  if (code === "model_unreachable") {
    return "model_unreachable";
  }
  return "agent_unreachable";
}

/** French title and next step of an assistant error (UX §6.3). */
export function assistantErrorMessage(code: AssistantErrorCode): OfferErrorMessage {
  if (code === "agent_unreachable" || code === "model_unreachable") {
    // UX §6.3 only has a chat-level "Agent injoignable" row: in the assistant,
    // an unreachable model and an unreachable runtime lead to the same action.
    return offerErrorMessage("agent_unreachable");
  }
  return offerErrorMessage("model_not_configured");
}
