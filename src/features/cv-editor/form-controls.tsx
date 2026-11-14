import type { ReactNode } from "react";

import { Field } from "../../components/ui";

const CONTROL_CLASSES =
  "w-full rounded-1 border border-line-strong px-2 py-1 text-md text-ink transition-colors";

/** Shared control surface; the highlight background is the 2 s post-acceptance mark. */
export function controlClasses(highlighted: boolean): string {
  return `${CONTROL_CLASSES} ${highlighted ? "bg-highlight" : "bg-paper"}`;
}

export interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: "text" | "email" | "tel" | "url";
  hint?: string;
  message?: string;
  highlighted?: boolean;
}

export function TextField({
  label,
  value,
  onChange,
  type = "text",
  hint,
  message,
  highlighted = false,
}: TextFieldProps) {
  return (
    <Field label={label} hint={hint} message={message}>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={controlClasses(highlighted)}
      />
    </Field>
  );
}

export interface TextAreaFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  message?: string;
  rows?: number;
  highlighted?: boolean;
}

export function TextAreaField({
  label,
  value,
  onChange,
  hint,
  message,
  rows = 5,
  highlighted = false,
}: TextAreaFieldProps) {
  return (
    <Field label={label} hint={hint} message={message}>
      <textarea
        rows={rows}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={controlClasses(highlighted)}
      />
    </Field>
  );
}

export interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  message?: string;
  highlighted?: boolean;
}

export function SelectField({
  label,
  value,
  onChange,
  children,
  message,
  highlighted = false,
}: SelectFieldProps) {
  return (
    <Field label={label} message={message}>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={controlClasses(highlighted)}
      >
        {children}
      </select>
    </Field>
  );
}
