import type { ReactNode } from "react";

export interface CoverageListProps {
  heading: string;
  /** Shown when the list has no item (UX §4.3.3). */
  emptyText: string;
  items: ReactNode[];
}

/**
 * A titled `<ul>` of coverage rows. The empty message is a plain paragraph,
 * not an empty list, so assistive technologies do not announce a list with
 * zero items.
 */
export function CoverageList({ heading, emptyText, items }: CoverageListProps) {
  return (
    <section>
      <h4 className="mt-3 mb-1 text-xs text-ink-soft">{heading}</h4>
      {items.length === 0 ? (
        <p className="text-sm text-ink-muted">{emptyText}</p>
      ) : (
        <ul className="m-0 list-none p-0">{items}</ul>
      )}
    </section>
  );
}
