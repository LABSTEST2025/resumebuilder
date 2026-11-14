import type { ReactNode } from "react";

export type AlertVariant = "error" | "warning" | "info";

export interface AlertProps {
  variant?: AlertVariant;
  /** Bold heading of the alert (UX §6.3). */
  title: string;
  /** Follow-up sentence that says what to do next. */
  children?: ReactNode;
  /** Optional action, e.g. a retry button. */
  action?: ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<AlertVariant, string> = {
  error: "border-danger bg-danger-bg",
  warning: "border-warn bg-paper",
  info: "border-focus bg-info-bg",
};

const ICON_CLASSES: Record<AlertVariant, string> = {
  error: "text-danger",
  warning: "text-warn",
  info: "text-focus",
};

const TITLE_CLASSES: Record<AlertVariant, string> = {
  error: "text-danger",
  warning: "text-warn",
  info: "text-ink",
};

/** Error / warning / information alert, announced to assistive technology. */
export function Alert({ variant = "error", title, children, action, className }: AlertProps) {
  const classes = ["mb-4 flex gap-3 rounded-1 border px-4 py-3", VARIANT_CLASSES[variant], className]
    .filter(Boolean)
    .join(" ");

  return (
    <div role="alert" className={classes}>
      <span aria-hidden="true" className={["font-bold", ICON_CLASSES[variant]].join(" ")}>
        !
      </span>
      <div className="flex-1">
        <strong className={TITLE_CLASSES[variant]}>{title}</strong>
        {children ? <p className="m-0 mt-1">{children}</p> : null}
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
    </div>
  );
}
