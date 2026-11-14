"use client";

import { StatusText } from "../../components/ui";
import { isCvEmpty } from "../../domain/cv/blank";
import { useAppState } from "../../state/hooks";
import { SAVE_ERROR_TEXT, SAVE_SAVED_TEXT } from "./texts";
import { useThrottledValue } from "./use-throttled-value";

const THROTTLE_MS = 1000;

/**
 * S0 save indicator (UX §4.0, FR12). It reads `persistence.status` but stays
 * idle while there is nothing to save: an empty CV with no active offer shows
 * no indicator, even when a valid (empty) envelope was hydrated and the reducer
 * reports `saved` (review #32). Updates are throttled to one per second.
 */
export function SaveIndicator() {
  const status = useAppState((state) => state.persistence.status);
  const cv = useAppState((state) => state.cv);
  const offer = useAppState((state) => state.offer);

  const hasData = offer !== null || !isCvEmpty(cv);
  const visibleStatus = status === "saved" && !hasData ? "idle" : status;
  const throttled = useThrottledValue(visibleStatus, THROTTLE_MS);

  if (throttled === "idle") {
    // Keep an empty live region so the first announcement is not missed.
    return <span role="status" className="text-xs" />;
  }

  return (
    <StatusText tone={throttled === "saved" ? "ok" : "danger"}>
      {throttled === "saved" ? SAVE_SAVED_TEXT : SAVE_ERROR_TEXT}
    </StatusText>
  );
}
