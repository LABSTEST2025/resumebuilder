import type { ComponentPropsWithRef } from "react";

export interface IconButtonProps extends Omit<ComponentPropsWithRef<"button">, "aria-label" | "title"> {
  /** Required accessible name, also used as the native tooltip (UX §4.1.2). */
  label: string;
}

const CLASSES =
  "inline-grid h-8 w-8 place-items-center rounded-1 border border-line bg-paper text-md text-ink disabled:cursor-not-allowed disabled:opacity-40";

/** 32 × 32 icon button: the glyph is decorative, the label carries the meaning. */
export function IconButton({
  label,
  type = "button",
  className,
  children,
  ...rest
}: IconButtonProps) {
  const classes = [CLASSES, className].filter(Boolean).join(" ");

  return (
    <button {...rest} type={type} aria-label={label} title={label} className={classes}>
      <span aria-hidden="true">{children}</span>
    </button>
  );
}
