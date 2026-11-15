"use client";

import { useEffect, useImperativeHandle, useRef, useState } from "react";
import type { KeyboardEvent, ReactNode, Ref } from "react";

import { Button } from "./button";
import { IconButton } from "./icon-button";

/**
 * Focus targets exposed by `RepeatableEntry`. The owning feature manages focus
 * after a move or a removal (UX J2) without querying this component's markup:
 * the title is programmatically focusable (`tabIndex={-1}`) and the two move
 * buttons are the ones rendered by the entry.
 */
export interface RepeatableEntryHandle {
  readonly title: HTMLHeadingElement | null;
  readonly moveUp: HTMLButtonElement | null;
  readonly moveDown: HTMLButtonElement | null;
}

export interface RepeatableEntryLabels {
  /** « Monter » */
  moveUp: string;
  /** « Descendre » */
  moveDown: string;
  /** « Supprimer » */
  remove: string;
  /** « Supprimer cette entrée ? » */
  confirmQuestion: string;
  /** « Supprimer définitivement » */
  confirmRemove: string;
  /** « Annuler » */
  cancel: string;
}

export interface RepeatableEntryProps {
  /** Entry summary shown in the block header (e.g. "Poste, Entreprise" or "Expérience n° 2 (vide)"). */
  title: string;
  labels: RepeatableEntryLabels;
  /** Fields of the entry. */
  children: ReactNode;
  /** Called once the deletion is confirmed (immediately when `isEmpty`). */
  onRemove: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  /** Disables « Monter » (first entry). */
  isFirst?: boolean;
  /** Disables « Descendre » (last entry). */
  isLast?: boolean;
  /** A blank entry is removed without confirmation (UX J2.3). */
  isEmpty?: boolean;
  /** Optional controlled confirmation; lets the parent keep one open at a time. */
  confirming?: boolean;
  onConfirmingChange?: (confirming: boolean) => void;
  className?: string;
  /** Exposes the title and move buttons so the owner can manage focus (UX J2). */
  ref?: Ref<RepeatableEntryHandle>;
}

const UP_GLYPH = "↑";
const DOWN_GLYPH = "↓";
const REMOVE_GLYPH = "×";

/**
 * Repeatable entry: header + field body + reorder/remove actions, with the
 * inline delete confirmation of UX J2. Presentation only: the parent owns the
 * data and the actual mutations.
 */
export function RepeatableEntry({
  title,
  labels,
  children,
  onRemove,
  onMoveUp,
  onMoveDown,
  isFirst = false,
  isLast = false,
  isEmpty = false,
  confirming,
  onConfirmingChange,
  className,
  ref,
}: RepeatableEntryProps) {
  const [uncontrolledConfirming, setUncontrolledConfirming] = useState(false);
  const isControlled = confirming !== undefined;
  const isConfirming = isControlled ? confirming : uncontrolledConfirming;

  const titleRef = useRef<HTMLHeadingElement>(null);
  const moveUpRef = useRef<HTMLButtonElement>(null);
  const moveDownRef = useRef<HTMLButtonElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const removeRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);

  useImperativeHandle(
    ref,
    () => ({
      get title() {
        return titleRef.current;
      },
      get moveUp() {
        return moveUpRef.current;
      },
      get moveDown() {
        return moveDownRef.current;
      },
    }),
    [],
  );

  const setConfirming = (next: boolean) => {
    if (!isControlled) {
      setUncontrolledConfirming(next);
    }
    onConfirmingChange?.(next);
  };

  useEffect(() => {
    if (isConfirming) {
      cancelRef.current?.focus();
      return;
    }
    if (restoreFocus.current) {
      restoreFocus.current = false;
      removeRef.current?.focus();
    }
  }, [isConfirming]);

  const handleRemoveClick = () => {
    if (isEmpty) {
      onRemove();
      return;
    }
    setConfirming(true);
  };

  const cancel = () => {
    restoreFocus.current = true;
    setConfirming(false);
  };

  const confirm = () => {
    setConfirming(false);
    onRemove();
  };

  const handleConfirmKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      cancel();
    }
  };

  const moveUpLabel = `${labels.moveUp} : ${title}`;
  const moveDownLabel = `${labels.moveDown} : ${title}`;
  const removeLabel = `${labels.remove} : ${title}`;
  const classes = ["mb-3 rounded-2 border border-line p-3", className]
    .filter(Boolean)
    .join(" ");

  return (
    <section className={classes}>
      <div className="mb-3 flex items-center gap-2">
        <h3
          ref={titleRef}
          tabIndex={-1}
          className={[
            "flex-1 text-sm font-semibold",
            isEmpty ? "text-ink-muted" : "text-ink",
          ].join(" ")}
        >
          {title}
        </h3>
        {isConfirming ? (
          <div className="flex items-center gap-2 text-xs" onKeyDown={handleConfirmKeyDown}>
            <span>{labels.confirmQuestion}</span>
            <Button variant="danger" onClick={confirm}>
              {labels.confirmRemove}
            </Button>
            <Button variant="secondary" ref={cancelRef} onClick={cancel}>
              {labels.cancel}
            </Button>
          </div>
        ) : (
          <div className="flex gap-1">
            <IconButton
              ref={moveUpRef}
              label={moveUpLabel}
              disabled={isFirst || !onMoveUp}
              onClick={onMoveUp}
            >
              {UP_GLYPH}
            </IconButton>
            <IconButton
              ref={moveDownRef}
              label={moveDownLabel}
              disabled={isLast || !onMoveDown}
              onClick={onMoveDown}
            >
              {DOWN_GLYPH}
            </IconButton>
            <IconButton ref={removeRef} label={removeLabel} onClick={handleRemoveClick}>
              {REMOVE_GLYPH}
            </IconButton>
          </div>
        )}
      </div>
      {children}
    </section>
  );
}
