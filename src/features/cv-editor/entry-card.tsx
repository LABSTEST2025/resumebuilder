import type { ReactNode } from "react";

import { RepeatableEntry } from "../../components/ui";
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

export interface EntryCardProps {
  title: string;
  isFirst: boolean;
  isLast: boolean;
  isEmpty: boolean;
  confirming: boolean;
  onConfirmingChange: (confirming: boolean) => void;
  onRemove: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  register: (element: HTMLDivElement | null) => void;
  children: ReactNode;
}

/**
 * Wraps one `RepeatableEntry` and registers its DOM subtree: the parent feature
 * uses it to move the focus after add / remove / move (UX J2, §7.8).
 */
export function EntryCard({
  title,
  isFirst,
  isLast,
  isEmpty,
  confirming,
  onConfirmingChange,
  onRemove,
  onMoveUp,
  onMoveDown,
  register,
  children,
}: EntryCardProps) {
  return (
    <div ref={register}>
      <RepeatableEntry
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
