import { useCallback, useEffect, useRef, type ReactNode } from "react";

import { RepeatableEntry, type RepeatableEntryHandle } from "../../components/ui";
import {
  CANCEL,
  CONFIRM_QUESTION,
  CONFIRM_REMOVE,
  MOVE_DOWN,
  MOVE_UP,
  REMOVE,
} from "./texts";

const ENTRY_LABELS = {
  moveUp: MOVE_UP,
  moveDown: MOVE_DOWN,
  remove: REMOVE,
  confirmQuestion: CONFIRM_QUESTION,
  confirmRemove: CONFIRM_REMOVE,
  cancel: CANCEL,
};

/** DOM and focus targets of one entry, published to the editor feature. */
export interface EntryRegistration {
  container: HTMLDivElement;
  focus: RepeatableEntryHandle;
}

export interface EntryCardProps {
  entryId: string;
  title: string;
  isFirst: boolean;
  isLast: boolean;
  isEmpty: boolean;
  confirming: boolean;
  onConfirmingChange: (confirming: boolean) => void;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  registerEntry: (id: string, registration: EntryRegistration | null) => void;
  children: ReactNode;
}

/**
 * Wraps one `RepeatableEntry` and registers its DOM subtree and focus targets:
 * the parent feature uses them to move the focus after add / remove / move
 * (UX J2, §7.8) without querying the UI-kit markup.
 */
export function EntryCard({
  entryId,
  title,
  isFirst,
  isLast,
  isEmpty,
  confirming,
  onConfirmingChange,
  onRemove,
  onMoveUp,
  onMoveDown,
  registerEntry,
  children,
}: EntryCardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const focusRef = useRef<RepeatableEntryHandle>(null);

  const register = useCallback(
    (registration: EntryRegistration | null) => registerEntry(entryId, registration),
    [entryId, registerEntry],
  );

  useEffect(() => {
    const container = containerRef.current;
    const focus = focusRef.current;
    if (container === null || focus === null) {
      return;
    }
    register({ container, focus });
    return () => register(null);
  }, [register]);

  return (
    <div ref={containerRef}>
      <RepeatableEntry
        ref={focusRef}
        title={title}
        labels={ENTRY_LABELS}
        isFirst={isFirst}
        isLast={isLast}
        isEmpty={isEmpty}
        confirming={confirming}
        onConfirmingChange={onConfirmingChange}
        onRemove={onRemove}
        onMoveUp={onMoveUp}
        onMoveDown={onMoveDown}
      >
        {children}
      </RepeatableEntry>
    </div>
  );
}
