import type { ReactNode } from "react";

export type TagVariant = "neutral" | "highlight" | "ok" | "warn";

export interface TagProps {
  variant?: TagVariant;
  children: ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<TagVariant, string> = {
  neutral: "border-line bg-paper text-xs font-semibold text-ink-muted",
  highlight: "border-highlight bg-highlight text-sm font-normal text-ink",
  ok: "border-ok bg-paper text-xs font-semibold text-ok",
  warn: "border-warn bg-paper text-xs font-semibold text-warn",
};

/** Small label, used for keywords and card states (UX §8.4). */
export function Tag({ variant = "neutral", children, className }: TagProps) {
  const classes = [
    "inline-block whitespace-nowrap rounded-1 border px-2",
    VARIANT_CLASSES[variant],
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return <span className={classes}>{children}</span>;
}
