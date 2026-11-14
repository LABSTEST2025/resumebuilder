import type { ComponentPropsWithRef } from "react";

export type ButtonVariant = "primary" | "secondary" | "danger" | "link";

export interface ButtonProps extends ComponentPropsWithRef<"button"> {
  variant?: ButtonVariant;
  /** Sets `aria-busy` and disables the button while a task runs. */
  busy?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "min-h-10 border border-transparent bg-ink px-4 text-sm font-semibold text-paper hover:bg-ink-soft",
  secondary:
    "min-h-10 border border-line-strong bg-paper px-4 text-sm font-semibold text-ink hover:bg-desk",
  danger: "min-h-10 border border-transparent bg-danger px-4 text-sm font-semibold text-paper",
  link: "border-0 bg-transparent p-0 text-sm font-normal text-focus underline",
};

const BASE_CLASSES =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-1 disabled:cursor-not-allowed disabled:opacity-50";

/** Native button styled with the design tokens (UX §8.4). */
export function Button({
  variant = "primary",
  busy = false,
  type = "button",
  className,
  disabled,
  ...rest
}: ButtonProps) {
  const classes = [BASE_CLASSES, VARIANT_CLASSES[variant], className].filter(Boolean).join(" ");

  return (
    <button
      {...rest}
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={classes}
    />
  );
}
