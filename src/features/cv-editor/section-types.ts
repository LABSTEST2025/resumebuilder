import type { MoveDirection } from "../../domain/cv/operations";
import type { AppAction } from "../../state/types";
import type { EntryRegistration } from "./entry-card";

/** Entry actions shared by every repeatable section; the parent owns the state. */
export interface SectionHandlers {
  onAdd: () => void;
  onRemove: (id: string) => void;
  onMove: (id: string, direction: MoveDirection) => void;
  onConfirmingChange: (id: string, open: boolean) => void;
  registerEntry: (id: string, registration: EntryRegistration | null) => void;
  /** Id of the entry whose inline confirmation is open, if it belongs to this section. */
  confirmingId: string | null;
}

export interface SectionBaseProps extends SectionHandlers {
  dispatch: (action: AppAction) => void;
  highlightedTarget: string | null;
}
