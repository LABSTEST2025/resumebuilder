"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { MouseEvent } from "react";

import { readTarget } from "../../domain/cv/proposals";
import type { MoveDirection } from "../../domain/cv/operations";
import type { Cv, RepeatableSection, SectionEntryMap } from "../../domain/cv/schema";
import { useAppDispatch, useAppState } from "../../state/hooks";
import { EducationSection } from "./education-section";
import { ExperienceSection } from "./experience-section";
import { addButtonId, headingId, SECTION_IDS } from "./ids";
import { LanguageSection } from "./language-section";
import { PersonalSection } from "./personal-section";
import { ProfileSection } from "./profile-section";
import { ProjectSection } from "./project-section";
import type { SectionHandlers } from "./section-types";
import { SkillSection } from "./skill-section";
import {
  acceptedAnnouncement,
  EDITOR_ANNOUNCER_LABEL,
  EDITOR_ARIA_LABEL,
  JUMP_TO,
  MOVE_DOWN,
  MOVE_UP,
  REMOVED_ANNOUNCEMENT,
  REPEATABLE_SECTION_TEXTS,
  SECTION_TITLES,
} from "./texts";

/**
 * Maximum year proposed by the month/year lists. A fixed value is the server
 * snapshot so neither the server nor the hydration pass calls `new Date()` (a
 * hydration mismatch at a year boundary); the client snapshot computes the real
 * current year + 5.
 */
const INITIAL_MAX_YEAR = 2030;

/** Duration of the post-acceptance highlight (UX §4.1.3 `S1.after-accept`, FR23). */
const HIGHLIGHT_MS = 2000;

const subscribeToNothing = () => () => {};
const getClientMaxYear = () => new Date().getFullYear() + 5;
const getServerMaxYear = () => INITIAL_MAX_YEAR;

const JUMP_TARGETS = [
  { id: SECTION_IDS.identity, label: SECTION_TITLES.identity },
  { id: SECTION_IDS.profile, label: SECTION_TITLES.profile },
  { id: SECTION_IDS.experiences, label: SECTION_TITLES.experiences },
  { id: SECTION_IDS.educations, label: SECTION_TITLES.educations },
  { id: SECTION_IDS.skills, label: SECTION_TITLES.skills },
  { id: SECTION_IDS.languages, label: SECTION_TITLES.languages },
  { id: SECTION_IDS.projects, label: SECTION_TITLES.projects },
] as const;

type PendingFocus =
  | { kind: "add"; section: RepeatableSection }
  | { kind: "firstField"; section: RepeatableSection; entryId: string }
  | { kind: "title"; section: RepeatableSection; entryId: string }
  | {
      kind: "move";
      section: RepeatableSection;
      entryId: string;
      direction: MoveDirection;
    };

interface ConfirmingEntry {
  section: RepeatableSection;
  id: string;
}

/**
 * Announced text plus a sequence number rendered (hidden) inside the live
 * region. Two identical consecutive announcements would otherwise be a no-op
 * state update and leave the DOM untouched, so screen readers would not read
 * the second one; the sequence makes every announcement a DOM change.
 */
interface Announcement {
  text: string;
  sequence: number;
}

function entryKey(section: RepeatableSection, id: string): string {
  return `${section}:${id}`;
}

function sectionEntries(cv: Cv, section: RepeatableSection): SectionEntryMap[RepeatableSection][] {
  switch (section) {
    case "links":
      return cv.personal.links;
    case "experiences":
      return cv.experiences;
    case "educations":
      return cv.educations;
    case "skillCategories":
      return cv.skillCategories;
    case "languages":
      return cv.languages;
    case "projects":
      return cv.projects;
  }
}

function newId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // UUID v4 fallback for environments without `crypto.randomUUID` (jsdom).
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x40;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0"));
  return [
    hex.slice(0, 4).join(""),
    hex.slice(4, 6).join(""),
    hex.slice(6, 8).join(""),
    hex.slice(8, 10).join(""),
    hex.slice(10, 16).join(""),
  ].join("-");
}

/**
 * S1 — CV section editor (FR1–FR8, FR23 side effect).
 *
 * Every mutation goes through the store dispatch; this feature never imports
 * another feature and never writes the CV itself. Focus management and the
 * aria-live region follow UX J2 / §4.1.2 / §7.8:
 * - add: focus the first field of the new entry;
 * - remove: next entry title, else previous, else the section add button;
 * - move: keep the used button focused, or its sibling when it becomes disabled.
 */
export function CvEditor() {
  const cv = useAppState((state) => state.cv);
  const lastAccepted = useAppState((state) => state.lastAccepted);
  const dispatch = useAppDispatch();

  // Client-only, hydration-safe: the server snapshot is a fixed value, the
  // browser computes the real upper bound. No `new Date()` during server render.
  const maxYear = useSyncExternalStore(
    subscribeToNothing,
    getClientMaxYear,
    getServerMaxYear,
  );
  const [announcement, setAnnouncement] = useState<Announcement>({ text: "", sequence: 0 });
  const [pendingFocus, setPendingFocus] = useState<PendingFocus | null>(null);
  const [confirming, setConfirming] = useState<ConfirmingEntry | null>(null);
  const [highlightedTarget, setHighlightedTarget] = useState<string | null>(null);

  const entryElements = useRef(new Map<string, HTMLDivElement>());
  const lastNonce = useRef<number | null>(lastAccepted?.nonce ?? null);
  const highlightTimer = useRef<number | null>(null);
  // Latest CV for the acceptance effect, which must not re-run when the CV
  // changes during the 2 s highlight.
  const cvRef = useRef(cv);

  useEffect(() => {
    cvRef.current = cv;
  }, [cv]);

  const announce = useCallback((text: string) => {
    setAnnouncement((previous) => ({ text, sequence: previous.sequence + 1 }));
  }, []);

  const registerEntry = useCallback(
    (section: RepeatableSection, id: string, element: HTMLDivElement | null) => {
      const key = entryKey(section, id);
      if (element === null) {
        entryElements.current.delete(key);
      } else {
        entryElements.current.set(key, element);
      }
    },
    [],
  );

  function handleAdd(section: RepeatableSection): void {
    const id = newId();
    dispatch({ type: "cv/addEntry", section, id });
    announce(REPEATABLE_SECTION_TEXTS[section].added);
    setPendingFocus({ kind: "firstField", section, entryId: id });
  }

  function handleRemove(section: RepeatableSection, id: string): void {
    const entries = sectionEntries(cv, section);
    const index = entries.findIndex((entry) => entry.id === id);
    const next = entries[index + 1] ?? entries[index - 1];

    dispatch({ type: "cv/removeEntry", section, id });
    setConfirming(null);
    announce(REMOVED_ANNOUNCEMENT);
    setPendingFocus(
      next === undefined
        ? { kind: "add", section }
        : { kind: "title", section, entryId: next.id },
    );
  }

  function handleMove(
    section: RepeatableSection,
    id: string,
    direction: MoveDirection,
  ): void {
    const entries = sectionEntries(cv, section);
    const index = entries.findIndex((entry) => entry.id === id);
    if (index === -1) {
      return;
    }
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= entries.length) {
      return;
    }

    dispatch({ type: "cv/moveEntry", section, id, direction });
    announce(REPEATABLE_SECTION_TEXTS[section].moved(targetIndex + 1, entries.length));
    setPendingFocus({ kind: "move", section, entryId: id, direction });
  }

  function handleConfirming(section: RepeatableSection, id: string, open: boolean): void {
    setConfirming(open ? { section, id } : null);
  }

  useEffect(() => {
    if (pendingFocus === null) {
      return;
    }
    const pending = pendingFocus;
    // Consume the request once, after the effect: any later CV edit (typing)
    // must not steal focus again. A microtask avoids a cascading sync setState.
    const consume = () => {
      setPendingFocus((current) => (current === pending ? null : current));
    };
    queueMicrotask(consume);

    if (pending.kind === "add") {
      document.getElementById(addButtonId(pending.section))?.focus();
      return;
    }

    const container = entryElements.current.get(entryKey(pending.section, pending.entryId));
    if (container === undefined) {
      document.getElementById(addButtonId(pending.section))?.focus();
      return;
    }

    if (pending.kind === "firstField") {
      const control = container.querySelector<HTMLElement>("input, textarea, select");
      control?.focus();
    } else if (pending.kind === "title") {
      const title = container.querySelector<HTMLElement>("h3");
      if (title !== null) {
        // The RepeatableEntry header is a plain h3: make it programmatically
        // focusable for this one move (UX J2.5).
        title.tabIndex = -1;
        title.focus();
      }
    } else {
      const usedPrefix = pending.direction === "up" ? MOVE_UP : MOVE_DOWN;
      const otherPrefix = pending.direction === "up" ? MOVE_DOWN : MOVE_UP;
      const used = container.querySelector<HTMLButtonElement>(
        `button[aria-label^="${usedPrefix} : "]`,
      );
      if (used !== null && !used.disabled) {
        used.focus();
      } else {
        container
          .querySelector<HTMLButtonElement>(`button[aria-label^="${otherPrefix} : "]`)
          ?.focus();
      }
    }
  }, [pendingFocus, cv]);

  // Tie the highlight to the acceptance event only: a CV edit during the 2 s
  // must neither cancel the timer nor restart it (UX §4.1.3 `S1.after-accept`).
  useEffect(() => {
    if (lastAccepted === null || lastAccepted.nonce === lastNonce.current) {
      return;
    }
    lastNonce.current = lastAccepted.nonce;
    setHighlightedTarget(lastAccepted.target);

    const target = readTarget(cvRef.current, lastAccepted.target);
    announce(acceptedAnnouncement(target?.label ?? "CV"));

    if (highlightTimer.current !== null) {
      window.clearTimeout(highlightTimer.current);
    }
    highlightTimer.current = window.setTimeout(() => {
      highlightTimer.current = null;
      setHighlightedTarget(null);
    }, HIGHLIGHT_MS);
  }, [lastAccepted, announce]);

  useEffect(
    () => () => {
      if (highlightTimer.current !== null) {
        window.clearTimeout(highlightTimer.current);
      }
    },
    [],
  );

  function focusSection(event: MouseEvent<HTMLAnchorElement>, sectionId: string): void {
    event.preventDefault();
    const heading = document.getElementById(headingId(sectionId));
    if (heading === null) {
      return;
    }
    heading.focus();
    // jsdom (unit tests) does not implement scrollIntoView.
    heading.scrollIntoView?.({ block: "start" });
  }

  function sectionHandlers(section: RepeatableSection): SectionHandlers {
    return {
      onAdd: () => handleAdd(section),
      onRemove: (id) => handleRemove(section, id),
      onMove: (id, direction) => handleMove(section, id, direction),
      onConfirmingChange: (id, open) => handleConfirming(section, id, open),
      registerEntry: (id, element) => registerEntry(section, id, element),
      confirmingId: confirming !== null && confirming.section === section ? confirming.id : null,
    };
  }

  return (
    <section
      aria-label={EDITOR_ARIA_LABEL}
      className="min-w-0 flex-1 overflow-auto border-r border-line bg-paper p-4"
    >
      <nav aria-label="Aller à" className="mb-4 text-sm text-ink-soft">
        <span>{JUMP_TO} </span>
        {JUMP_TARGETS.map((target, index) => (
          <span key={target.id}>
            {index > 0 ? ", " : null}
            <a
              href={`#${target.id}`}
              className="text-focus underline"
              onClick={(event) => focusSection(event, target.id)}
            >
              {target.label}
            </a>
          </span>
        ))}
      </nav>

      <p
        role="status"
        aria-live="polite"
        aria-atomic="true"
        aria-label={EDITOR_ANNOUNCER_LABEL}
        className="sr-only"
      >
        {announcement.text}
        <span aria-hidden="true">{announcement.sequence}</span>
      </p>

      <PersonalSection
        cv={cv}
        dispatch={dispatch}
        highlightedTarget={highlightedTarget}
        {...sectionHandlers("links")}
      />
      <ProfileSection cv={cv} dispatch={dispatch} highlightedTarget={highlightedTarget} />
      <ExperienceSection
        cv={cv}
        dispatch={dispatch}
        highlightedTarget={highlightedTarget}
        maxYear={maxYear}
        {...sectionHandlers("experiences")}
      />
      <EducationSection
        cv={cv}
        dispatch={dispatch}
        highlightedTarget={highlightedTarget}
        maxYear={maxYear}
        {...sectionHandlers("educations")}
      />
      <SkillSection
        cv={cv}
        dispatch={dispatch}
        highlightedTarget={highlightedTarget}
        {...sectionHandlers("skillCategories")}
      />
      <LanguageSection
        cv={cv}
        dispatch={dispatch}
        highlightedTarget={highlightedTarget}
        {...sectionHandlers("languages")}
      />
      <ProjectSection
        cv={cv}
        dispatch={dispatch}
        highlightedTarget={highlightedTarget}
        {...sectionHandlers("projects")}
      />
    </section>
  );
}
