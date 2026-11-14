"use client";

import { cloneElement, useId } from "react";
import type { ReactElement, ReactNode } from "react";

/** Accessibility attributes injected into the single control of a field. */
export interface FieldControlProps {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}

export interface FieldProps {
  /** Visible label, rendered above the control (UX §4.1.2). */
  label: string;
  /** A single native control (input, textarea, select…). */
  children: ReactElement<FieldControlProps>;
  /** Help text linked by `aria-describedby`. */
  hint?: ReactNode;
  /** Inline warning or error linked by `aria-describedby`. */
  message?: ReactNode;
  /** An error message also marks the control `aria-invalid`. */
  messageTone?: "warning" | "error";
  /** Explicit control id; generated when omitted. */
  id?: string;
}

const MESSAGE_CLASSES = {
  warning: "text-xs text-warn",
  error: "text-xs font-semibold text-danger",
} as const;

/** Label + control + help + message, with the field attributes wired for a11y. */
export function Field({
  label,
  children,
  hint,
  message,
  messageTone = "warning",
  id,
}: FieldProps) {
  const generatedId = useId();
  const controlId = id ?? children.props.id ?? generatedId;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const messageId = message ? `${controlId}-message` : undefined;
  const describedBy =
    [children.props["aria-describedby"], hintId, messageId].filter(Boolean).join(" ") ||
    undefined;
  const isError = message != null && messageTone === "error";

  const control = cloneElement(children, {
    id: controlId,
    "aria-describedby": describedBy,
    ...(isError ? { "aria-invalid": true } : {}),
  });

  return (
    <div className="mb-3 flex flex-col gap-1">
      <label htmlFor={controlId} className="text-xs font-semibold text-ink-soft">
        {label}
      </label>
      {control}
      {hint ? (
        <p id={hintId} className="text-xs text-ink-muted">
          {hint}
        </p>
      ) : null}
      {message ? (
        <p id={messageId} className={MESSAGE_CLASSES[messageTone]}>
          {message}
        </p>
      ) : null}
    </div>
  );
}
