import type { ReactNode } from "react";

import { A2UICard } from "./A2UICard";

export interface MatchCardProps {
  heading: string;
  subtitle?: string;
  summary: string;
  coveredCount: string;
  requiredCount: string;
  footer: string;
  requiredList: ReactNode;
  preferredList: ReactNode;
}

/**
 * Percentage of required skills covered, or null when the offer lists no
 * required skill (UX §4.3.3: no bar in that case) or the counts are invalid.
 */
function progressPercent(coveredCount: string, requiredCount: string): number | null {
  const required = Number.parseInt(requiredCount, 10);
  const covered = Number.parseInt(coveredCount, 10);
  if (!Number.isFinite(required) || required <= 0 || !Number.isFinite(covered)) {
    return null;
  }
  return Math.max(0, Math.min(100, Math.round((covered / required) * 100)));
}

/**
 * C1 — CV / offer match card (UX §4.3.3). The text carries the counts; the
 * progress bar is decorative and hidden from assistive technologies.
 */
export function MatchCard({
  heading,
  subtitle,
  summary,
  coveredCount,
  requiredCount,
  footer,
  requiredList,
  preferredList,
}: MatchCardProps) {
  const percent = progressPercent(coveredCount, requiredCount);
  const trimmedSubtitle = subtitle?.trim();

  return (
    <A2UICard title={heading}>
      {trimmedSubtitle ? (
        <p className="mb-3 text-sm text-ink-soft">{trimmedSubtitle}</p>
      ) : null}
      <p className="mb-2 font-semibold">{summary}</p>
      {percent !== null ? (
        <div
          aria-hidden="true"
          className="mb-3 h-1.5 overflow-hidden rounded-1 bg-desk"
        >
          <div className="h-full bg-ok" style={{ width: `${percent}%` }} />
        </div>
      ) : null}
      {requiredList}
      {preferredList}
      <p className="mt-3 text-xs text-ink-muted">{footer}</p>
    </A2UICard>
  );
}
