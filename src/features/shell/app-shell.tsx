"use client";

import { useEffect, useRef, useState } from "react";

import { Alert, Button } from "../../components/ui";
import { useAppDispatch, useAppState } from "../../state/hooks";
import { AssistantPanel } from "../assistant";
import { CvEditor } from "../cv-editor";
import { CvPreview } from "../cv-preview";
import { OfferPanel } from "../offer";
import { AssistantDock } from "./assistant-dock";
import { SaveIndicator } from "./save-indicator";
import { Tabs, type TabId } from "./tabs";
import {
  APP_NAME,
  ASSISTANT,
  CLOSE_LABEL,
  CORRUPT_TEXT,
  CORRUPT_TITLE,
  SAVE_ERROR_BANNER_TEXT,
  SAVE_ERROR_TITLE,
  SKIP_TO_ASSISTANT,
  SKIP_TO_MAIN,
} from "./texts";
import { useIsWide } from "./use-is-wide";

const SKIP_LINK_CLASSES =
  "sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-1 focus:bg-paper focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink focus:shadow-page";

/**
 * S0 — application shell (UX §4.0). It assembles the features and owns only
 * presentation state: active tab, assistant placement, focus and banners. No
 * CV, offer or persistence rule lives here.
 */
export function AppShell() {
  const [activeTab, setActiveTab] = useState<TabId>("cv");
  const isWide = useIsWide();
  // `null` means "follow the breakpoint": open when docked, closed when the
  // assistant is a drawer. A user toggle overrides it until the breakpoint
  // changes (UX §4.0: the state is not persisted).
  const [assistantOverride, setAssistantOverride] = useState<boolean | null>(null);
  const [previousIsWide, setPreviousIsWide] = useState(isWide);
  // Adjust state during render (React docs) instead of an effect: a breakpoint
  // change resets the user override, so the assistant follows the layout.
  if (previousIsWide !== isWide) {
    setPreviousIsWide(isWide);
    setAssistantOverride(null);
  }
  const assistantOpen = assistantOverride ?? isWide;
  const focusTarget = useRef<"show" | "hide" | null>(null);

  const hydrated = useAppState((state) => state.hydrated);
  const corruptOnLoad = useAppState((state) => state.persistence.corruptOnLoad);
  const corruptDismissed = useAppState((state) => state.persistence.corruptDismissed);
  const saveStatus = useAppState((state) => state.persistence.status);
  const offerActive = useAppState((state) => state.offer !== null);
  const dispatch = useAppDispatch();

  // Move focus to the control that replaces the one the user just used.
  useEffect(() => {
    if (focusTarget.current === "show") {
      document
        .getElementById(isWide ? "assistant-show-rail" : "assistant-show-header")
        ?.focus();
    } else if (focusTarget.current === "hide") {
      document.getElementById("assistant-hide")?.focus();
    }
    focusTarget.current = null;
  }, [assistantOpen, isWide]);

  function toggleAssistant() {
    focusTarget.current = assistantOpen ? "show" : "hide";
    setAssistantOverride(!assistantOpen);
  }

  function closeAssistant() {
    focusTarget.current = "show";
    setAssistantOverride(false);
  }

  return (
    <div className="flex h-screen overflow-hidden bg-desk">
      <a href="#assistant-panel" className={SKIP_LINK_CLASSES}>
        {SKIP_TO_ASSISTANT}
      </a>
      <a href="#main-content" className={SKIP_LINK_CLASSES}>
        {SKIP_TO_MAIN}
      </a>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[var(--topbar-h)] shrink-0 items-center gap-4 border-b border-line bg-paper px-4">
          <h1 className="text-lg font-semibold">{APP_NAME}</h1>
          <Tabs active={activeTab} onChange={setActiveTab} offerActive={offerActive} />
          <div className="ml-auto flex items-center gap-3">
            {isWide ? null : (
              <Button
                id="assistant-show-header"
                variant="secondary"
                aria-expanded={assistantOpen}
                aria-controls="assistant-panel"
                onClick={toggleAssistant}
              >
                {ASSISTANT}
              </Button>
            )}
            <SaveIndicator />
          </div>
        </header>

        {corruptOnLoad && !corruptDismissed ? (
          <div className="border-b border-line bg-paper px-4 py-3">
            <div
              role="status"
              className="flex gap-3 rounded-1 border border-focus bg-info-bg px-4 py-3"
            >
              <span aria-hidden="true" className="font-bold text-focus">
                i
              </span>
              <div className="flex-1">
                <strong>{CORRUPT_TITLE}</strong>
                <p className="m-0 mt-1">{CORRUPT_TEXT}</p>
              </div>
              <Button
                variant="secondary"
                onClick={() => dispatch({ type: "ui/dismissCorruptBanner" })}
              >
                {CLOSE_LABEL}
              </Button>
            </div>
          </div>
        ) : null}

        {saveStatus === "error" ? (
          <div className="border-b border-line bg-paper px-4 pt-3">
            <Alert variant="error" title={SAVE_ERROR_TITLE}>
              {SAVE_ERROR_BANNER_TEXT}
            </Alert>
          </div>
        ) : null}

        <main
          id="main-content"
          tabIndex={-1}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          {hydrated ? (
            <>
              <div
                role="tabpanel"
                id="panel-cv"
                aria-labelledby="tab-cv"
                tabIndex={0}
                hidden={activeTab !== "cv"}
                className="flex min-h-0 flex-1"
              >
                <CvEditor />
                <CvPreview />
              </div>
              <div
                role="tabpanel"
                id="panel-offer"
                aria-labelledby="tab-offer"
                tabIndex={0}
                hidden={activeTab !== "offer"}
                className="min-h-0 flex-1 overflow-auto"
              >
                <OfferPanel />
              </div>
            </>
          ) : null}
        </main>
      </div>

      <AssistantDock
        open={assistantOpen}
        isWide={isWide}
        onToggle={toggleAssistant}
        onClose={closeAssistant}
      >
        <AssistantPanel />
      </AssistantDock>
    </div>
  );
}
