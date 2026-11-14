import type { ReactNode } from "react";

export type StatusTone = "ok" | "danger" | "muted" | "warn";

export interface StatusTextProps {
  tone?: StatusTone;
  /** Decorative glyph; defaults to a dot. The text alone carries the status. */
  icon?: ReactNode;
  /**
   * Announce the text as a polite live region. Keep the default for the save,
   * export and loading indicators; set `false` for static labels (for example
   * coverage rows) so screen readers are not flooded with announcements.
   */
  live?: boolean;
  children: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<StatusTone, string> = {
  ok: "text-ok",
  danger: "text-danger",
  muted: "text-ink-muted",
  warn: "text-warn",
};

/** Short colour + icon + text status; announced politely (UX §4.0, §7.5). */
export function StatusText({
  tone = "muted",
  icon = "●",
  live = true,
  children,
  className,
}: StatusTextProps) {
  const classes = ["inline-flex items-center gap-1 text-xs", TONE_CLASSES[tone], className]
    .filter(Boolean)
    .join(" ");

  return (
    <span role={live ? "status" : undefined} className={classes}>
      {icon != null ? <span aria-hidden="true">{icon}</span> : null}
      <span>{children}</span>
    </span>
  );
}
