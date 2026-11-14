"use client";

import { useRef, type KeyboardEvent } from "react";

import {
  OFFER_BADGE,
  OFFER_TAB_ACTIVE_LABEL,
  TAB_CV,
  TAB_OFFER,
  TABS_LABEL,
} from "./texts";

export type TabId = "cv" | "offer";

const TAB_IDS: readonly TabId[] = ["cv", "offer"];

export interface TabsProps {
  active: TabId;
  onChange: (tab: TabId) => void;
  offerActive: boolean;
}

const BASE_TAB_CLASSES =
  "inline-flex min-h-10 items-center gap-2 border-b-2 px-3 text-sm font-semibold";
const SELECTED_TAB_CLASSES = "border-ink text-ink";
const UNSELECTED_TAB_CLASSES = "border-transparent text-ink-muted hover:text-ink";

/**
 * ARIA tabs pattern (UX §4.0): left/right arrows, Home/End, automatic
 * activation. The panels are rendered by the shell and labelled by these tabs.
 */
export function Tabs({ active, onChange, offerActive }: TabsProps) {
  const refs = useRef<Record<TabId, HTMLButtonElement | null>>({ cv: null, offer: null });

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const index = TAB_IDS.indexOf(active);
    let next: TabId | null = null;

    switch (event.key) {
      case "ArrowRight":
        next = TAB_IDS[(index + 1) % TAB_IDS.length] ?? null;
        break;
      case "ArrowLeft":
        next = TAB_IDS[(index - 1 + TAB_IDS.length) % TAB_IDS.length] ?? null;
        break;
      case "Home":
        next = TAB_IDS[0] ?? null;
        break;
      case "End":
        next = TAB_IDS[TAB_IDS.length - 1] ?? null;
        break;
      default:
        return;
    }

    if (next === null) {
      return;
    }
    event.preventDefault();
    onChange(next);
    refs.current[next]?.focus();
  }

  function tabClasses(selected: boolean): string {
    return [BASE_TAB_CLASSES, selected ? SELECTED_TAB_CLASSES : UNSELECTED_TAB_CLASSES].join(" ");
  }

  return (
    <div role="tablist" aria-label={TABS_LABEL} className="flex items-center gap-1">
      <button
        ref={(element) => {
          refs.current.cv = element;
        }}
        type="button"
        role="tab"
        id="tab-cv"
        aria-selected={active === "cv"}
        aria-controls="panel-cv"
        tabIndex={active === "cv" ? 0 : -1}
        onClick={() => onChange("cv")}
        onKeyDown={handleKeyDown}
        className={tabClasses(active === "cv")}
      >
        {TAB_CV}
      </button>
      <button
        ref={(element) => {
          refs.current.offer = element;
        }}
        type="button"
        role="tab"
        id="tab-offer"
        aria-selected={active === "offer"}
        aria-controls="panel-offer"
        aria-label={offerActive ? OFFER_TAB_ACTIVE_LABEL : TAB_OFFER}
        tabIndex={active === "offer" ? 0 : -1}
        onClick={() => onChange("offer")}
        onKeyDown={handleKeyDown}
        className={tabClasses(active === "offer")}
      >
        {TAB_OFFER}
        {offerActive ? (
          <>
            {/* Keep the visible label "Offre 1 offre" tokenised with a space:
                WCAG 2.5.3 needs it inside the accessible name. */}
            {" "}
            <span
              aria-hidden="true"
              className="rounded-1 border border-line-strong px-1 text-xs font-normal text-ink-soft"
            >
              {OFFER_BADGE}
            </span>
          </>
        ) : null}
      </button>
    </div>
  );
}
