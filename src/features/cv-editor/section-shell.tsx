import type { ReactNode } from "react";

import { Button } from "../../components/ui";
import { headingId } from "./ids";

export interface SectionShellProps {
  id: string;
  title: string;
  children: ReactNode;
  addLabel?: string;
  addId?: string;
  onAdd?: () => void;
}

/**
 * One editor section: h2 title (programmatic focus target of the « Aller à »
 * links), fields, then the optional « Ajouter … » button at the end.
 */
export function SectionShell({ id, title, children, addLabel, addId, onAdd }: SectionShellProps) {
  return (
    <section
      id={id}
      aria-labelledby={headingId(id)}
      className="mb-6 border-t border-line pt-4 first:border-t-0 first:pt-0"
    >
      <h2
        id={headingId(id)}
        tabIndex={-1}
        className="mb-3 text-lg font-semibold text-ink"
      >
        {title}
      </h2>
      {children}
      {addLabel !== undefined && addId !== undefined && onAdd !== undefined ? (
        <Button id={addId} variant="secondary" onClick={onAdd}>
          {addLabel}
        </Button>
      ) : null}
    </section>
  );
}
