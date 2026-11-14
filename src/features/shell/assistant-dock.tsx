"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";

import { Button } from "../../components/ui";
import { ASSISTANT, HIDE_ASSISTANT, SHOW_ASSISTANT } from "./texts";

const FOCUSABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "textarea:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  '[tabindex]:not([tabindex="-1"])',
].join(", ");

export interface AssistantDockProps {
  open: boolean;
  isWide: boolean;
  onToggle: () => void;
  onClose: () => void;
  children: ReactNode;
}

/**
 * S0 assistant placement (UX §4.0): docked at 1280 px and above, a 44 px rail
 * when collapsed, and an overlay drawer below 1280 px. The panel stays mounted
 * while hidden so the conversation survives a toggle. The drawer traps focus
 * and closes on Escape.
 */
export function AssistantDock({ open, isWide, onToggle, onClose, children }: AssistantDockProps) {
  const drawerRef = useRef<HTMLDivElement>(null);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== "Tab" || drawerRef.current === null) {
      return;
    }

    const focusables = Array.from(
      drawerRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
    );
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (first === undefined || last === undefined) {
      return;
    }

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  if (isWide) {
    return (
      <>
        <div
          id="assistant-panel"
          tabIndex={-1}
          hidden={!open}
          className={open ? "relative h-screen w-[var(--assistant-w)] shrink-0" : ""}
        >
          {children}
          <Button
            id="assistant-hide"
            variant="secondary"
            aria-expanded={true}
            aria-controls="assistant-panel"
            onClick={onToggle}
            className="absolute right-3 top-2"
          >
            {HIDE_ASSISTANT}
          </Button>
        </div>
        {open ? null : (
          <div className="flex h-screen w-[var(--rail-w)] shrink-0 border-l border-line bg-paper">
            <button
              id="assistant-show-rail"
              type="button"
              aria-label={SHOW_ASSISTANT}
              aria-expanded={false}
              aria-controls="assistant-panel"
              onClick={onToggle}
              className="flex h-full w-full items-center justify-center text-sm font-semibold text-ink hover:bg-desk"
            >
              <span className="[writing-mode:vertical-rl]">{ASSISTANT}</span>
            </button>
          </div>
        )}
      </>
    );
  }

  return (
    <div
      ref={drawerRef}
      id="assistant-panel"
      tabIndex={-1}
      hidden={!open}
      role={open ? "dialog" : undefined}
      aria-modal={open ? true : undefined}
      aria-label={open ? ASSISTANT : undefined}
      onKeyDown={open ? handleKeyDown : undefined}
      className={
        open ? "fixed inset-y-0 right-0 z-50 w-[var(--assistant-w)] shadow-[var(--shadow-2)]" : ""
      }
    >
      {children}
      <Button
        id="assistant-hide"
        variant="secondary"
        aria-expanded={true}
        aria-controls="assistant-panel"
        onClick={onToggle}
        className="absolute right-3 top-2"
      >
        {HIDE_ASSISTANT}
      </Button>
    </div>
  );
}
