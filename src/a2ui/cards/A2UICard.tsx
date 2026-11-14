import { useId, type ReactNode } from "react";

export interface A2UICardProps {
  title: string;
  children: ReactNode;
}

/**
 * Shared A2UI card container (UX §8.4): bordered article labelled by its h3.
 * The heading id is generated locally so several cards can share the thread.
 */
export function A2UICard({ title, children }: A2UICardProps) {
  const headingId = useId();

  return (
    <article
      aria-labelledby={headingId}
      className="rounded-2 border border-line bg-paper px-4 py-3"
    >
      <h3 id={headingId} className="mb-1 text-md font-semibold">
        {title}
      </h3>
      {children}
    </article>
  );
}
