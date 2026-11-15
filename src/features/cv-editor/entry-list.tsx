import type { ReactNode } from "react";

import { isEntryBlank } from "../../domain/cv/blank";
import type { RepeatableSection, SectionEntryMap } from "../../domain/cv/schema";
import type { MoveDirection } from "../../domain/cv/operations";
import { EntryCard, type EntryRegistration } from "./entry-card";

export interface EntryListProps<S extends RepeatableSection> {
  section: S;
  entries: readonly SectionEntryMap[S][];
  title: (entry: SectionEntryMap[S], index: number) => string;
  confirmingId: string | null;
  onRemove: (id: string) => void;
  onMove: (id: string, direction: MoveDirection) => void;
  onConfirmingChange: (id: string, open: boolean) => void;
  registerEntry: (id: string, registration: EntryRegistration | null) => void;
  children: (entry: SectionEntryMap[S], index: number) => ReactNode;
}

/** Shared repetition of the entry list: ordering flags, blank state, actions. */
export function EntryList<S extends RepeatableSection>({
  section,
  entries,
  title,
  confirmingId,
  onRemove,
  onMove,
  onConfirmingChange,
  registerEntry,
  children,
}: EntryListProps<S>) {
  return (
    <>
      {entries.map((entry, index) => (
        <EntryCard
          key={entry.id}
          entryId={entry.id}
          title={title(entry, index)}
          isFirst={index === 0}
          isLast={index === entries.length - 1}
          isEmpty={isEntryBlank(section, entry)}
          confirming={confirmingId === entry.id}
          onConfirmingChange={(open) => onConfirmingChange(entry.id, open)}
          onRemove={() => onRemove(entry.id)}
          onMoveUp={() => onMove(entry.id, "up")}
          onMoveDown={() => onMove(entry.id, "down")}
          registerEntry={registerEntry}
        >
          {children(entry, index)}
        </EntryCard>
      ))}
    </>
  );
}
