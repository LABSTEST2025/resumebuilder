export interface CoverageRowProps {
  label: string;
  /** `"covered"` or `"missing"`; any other value renders a neutral row. */
  status: string;
}

/**
 * One coverage line (UX §4.3.3): decorative icon, skill label, and the status
 * as text. The status is never conveyed by colour alone.
 */
export function CoverageRow({ label, status }: CoverageRowProps) {
  const icon = status === "covered" ? "✓" : status === "missing" ? "○" : "•";

  return (
    <li className="flex gap-2 border-b border-desk py-1">
      <span aria-hidden="true" className="w-[1em] text-center">
        {icon}
      </span>
      <span className="flex-1">{label}</span>
      {status === "covered" ? (
        <span className="text-xs font-semibold text-ok">Couverte</span>
      ) : null}
      {status === "missing" ? (
        <span className="text-xs font-semibold text-warn">Manquante</span>
      ) : null}
    </li>
  );
}
