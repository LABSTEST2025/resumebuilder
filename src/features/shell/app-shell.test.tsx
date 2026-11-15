import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import cvFullJson from "../../../contracts/fixtures/cv-full.json";
import expectations from "../../../contracts/fixtures/expectations.json";
import offerDemo from "../../../contracts/fixtures/offer-demo.json";
import { createEmptyCv } from "../../domain/cv/empty";
import { Cv } from "../../domain/cv/schema";
import { ActiveOffer } from "../../domain/offer/schema";
import { AppStoreProvider } from "../../state/hooks";
import { PERSISTENCE_KEY, type StorageLike } from "../../state/persistence";
import { createAppStore } from "../../state/store";
import type { AppStore } from "../../state/types";
import { AppShell } from "./app-shell";

// The shell only needs the assistant entry point; CopilotKit is out of scope.
vi.mock("../assistant", () => ({
  AssistantPanel: ({ headerAction }: { headerAction?: ReactNode }) => (
    <div>
      {headerAction}
      <button type="button">Message</button>
    </div>
  ),
}));

// The shell tests assert placement, tabs and banners, not the content of the
// feature panels (each has its own suite). Cheap stubs keep every shell test
// far below the default timeout even when the whole suite runs in parallel.
vi.mock("../cv-editor", () => ({ CvEditor: () => <div data-testid="cv-editor" /> }));
vi.mock("../cv-preview", () => ({ CvPreview: () => <div data-testid="cv-preview" /> }));
vi.mock("../offer", () => ({ OfferPanel: () => <div data-testid="offer-panel" /> }));

// `next/font/local` is a build-time macro; the preview imports it for the CV
// font. A stable stub keeps the shell test focused on the shell.
vi.mock("next/font/local", () => ({
  default: () => ({ className: "cv-font", variable: "cv-font" }),
}));

interface MemoryStorage extends StorageLike {
  readonly values: Map<string, string>;
  failWrites: boolean;
}

function memoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const values = new Map(Object.entries(initial));
  const storage: MemoryStorage = {
    values,
    failWrites: false,
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      if (storage.failWrites) {
        throw new Error("QuotaExceededError");
      }
      values.set(key, value);
    },
  };
  return storage;
}

function fullCv(): Cv {
  return Cv.parse(cvFullJson);
}

function demoOffer(): ActiveOffer {
  return ActiveOffer.parse({
    id: "00000000-0000-4000-8000-000000000001",
    source: { kind: "url", url: offerDemo.url },
    analyzedAt: "2026-11-13T09:42:00Z",
    content: offerDemo.text,
    truncated: false,
    cvWasEmpty: false,
    keyPoints: expectations.offerDemo,
  });
}

function seededStore(cv: Cv, offer: ActiveOffer | null): AppStore {
  const storage = memoryStorage({
    [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv, offer }),
  });
  return createAppStore(storage);
}

function renderShell(store: AppStore) {
  return render(
    <AppStoreProvider store={store}>
      <AppShell />
    </AppStoreProvider>,
  );
}

const originalMatchMedia = window.matchMedia;

function mockMatchMedia(matches: boolean): void {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })) as unknown as typeof window.matchMedia;
}

afterEach(() => {
  cleanup();
  if (originalMatchMedia === undefined) {
    Reflect.deleteProperty(window, "matchMedia");
  } else {
    window.matchMedia = originalMatchMedia;
  }
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("AppShell — header and tabs", () => {
  it("renders the brand, the tablist and the CV panel by default", () => {
    mockMatchMedia(true);
    renderShell(seededStore(fullCv(), null));

    expect(screen.getByRole("heading", { level: 1, name: "Atelier CV" })).toBeInTheDocument();

    const tablist = screen.getByRole("tablist", { name: "Espaces de travail" });
    const cvTab = within(tablist).getByRole("tab", { name: "CV" });
    const offerTab = within(tablist).getByRole("tab", { name: "Offre" });

    expect(cvTab).toHaveAttribute("aria-selected", "true");
    expect(cvTab).toHaveAttribute("tabindex", "0");
    expect(offerTab).toHaveAttribute("aria-selected", "false");
    expect(offerTab).toHaveAttribute("tabindex", "-1");

    const panel = screen.getByRole("tabpanel", { name: "CV" });
    expect(panel).toHaveAttribute("aria-labelledby", "tab-cv");
  });

  it("follows the ARIA tabs pattern with arrows, Home and End", () => {
    mockMatchMedia(true);
    renderShell(seededStore(fullCv(), null));

    fireEvent.keyDown(screen.getByRole("tab", { name: "CV" }), { key: "ArrowRight" });

    const offerTab = screen.getByRole("tab", { name: "Offre" });
    expect(offerTab).toHaveAttribute("aria-selected", "true");
    expect(offerTab).toHaveFocus();
    expect(screen.getByRole("tabpanel", { name: "Offre" })).toBeVisible();
    expect(screen.queryByRole("tabpanel", { name: "CV" })).toBeNull();

    fireEvent.keyDown(offerTab, { key: "Home" });
    expect(screen.getByRole("tab", { name: "CV" })).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(screen.getByRole("tab", { name: "CV" }), { key: "End" });
    expect(screen.getByRole("tab", { name: "Offre" })).toHaveAttribute("aria-selected", "true");

    fireEvent.keyDown(screen.getByRole("tab", { name: "Offre" }), { key: "ArrowLeft" });
    expect(screen.getByRole("tab", { name: "CV" })).toHaveAttribute("aria-selected", "true");
  });

  it("labels the offer tab with the active offer badge", () => {
    mockMatchMedia(true);
    renderShell(seededStore(fullCv(), demoOffer()));

    const offerTab = screen.getByRole("tab", { name: "Offre, 1 offre, une offre active" });
    expect(within(offerTab).getByText("1 offre")).toBeInTheDocument();
  });
});

describe("AppShell — skip links", () => {
  it("targets the main content and the assistant", () => {
    mockMatchMedia(true);
    renderShell(seededStore(fullCv(), null));

    expect(screen.getByRole("link", { name: "Aller à l'assistant" })).toHaveAttribute(
      "href",
      "#assistant-panel",
    );
    expect(screen.getByRole("link", { name: "Aller au contenu" })).toHaveAttribute(
      "href",
      "#main-content",
    );
    expect(document.getElementById("main-content")?.tagName).toBe("MAIN");
    expect(document.getElementById("assistant-panel")).not.toBeNull();
  });

  it("focuses the assistant when it is already open", () => {
    mockMatchMedia(true);
    renderShell(seededStore(fullCv(), null));

    fireEvent.click(screen.getByRole("link", { name: "Aller à l'assistant" }));

    expect(document.getElementById("assistant-panel")).toHaveFocus();
  });

  it("opens the collapsed docked assistant before focusing it", () => {
    mockMatchMedia(true);
    renderShell(seededStore(fullCv(), null));

    fireEvent.click(screen.getByRole("button", { name: "Masquer l'assistant" }));
    expect(screen.queryByRole("button", { name: "Masquer l'assistant" })).toBeNull();

    fireEvent.click(screen.getByRole("link", { name: "Aller à l'assistant" }));

    expect(screen.getByRole("button", { name: "Masquer l'assistant" })).toBeInTheDocument();
    expect(document.getElementById("assistant-panel")).toHaveFocus();
  });

  it("opens the drawer before focusing it when the assistant is closed", () => {
    mockMatchMedia(false);
    renderShell(seededStore(fullCv(), null));

    expect(screen.queryByRole("dialog", { name: "Assistant" })).toBeNull();

    fireEvent.click(screen.getByRole("link", { name: "Aller à l'assistant" }));

    expect(screen.getByRole("dialog", { name: "Assistant" })).toBeInTheDocument();
    expect(document.getElementById("assistant-panel")).toHaveFocus();
  });
});

describe("AppShell — save indicator", () => {
  it("stays idle for an empty CV with no offer even when the envelope is saved", () => {
    mockMatchMedia(true);
    const store = seededStore(createEmptyCv(), null);
    renderShell(store);

    expect(store.getState().persistence.status).toBe("saved");
    expect(screen.queryByText("Enregistré dans ce navigateur")).toBeNull();
    expect(screen.queryByText("Non enregistré")).toBeNull();
  });

  it("shows the saved text once the CV has content", () => {
    mockMatchMedia(true);
    const store = seededStore(createEmptyCv(), null);
    renderShell(store);

    act(() => store.dispatch({ type: "cv/setSummary", value: "Bonjour" }));

    expect(screen.getByText("Enregistré dans ce navigateur")).toBeInTheDocument();
  });

  it("shows the save-error banner and the error text when persistence fails", () => {
    mockMatchMedia(true);
    const storage = memoryStorage();
    storage.failWrites = true;
    const store = createAppStore(storage);
    renderShell(store);

    act(() => store.dispatch({ type: "cv/setSummary", value: "Bonjour" }));

    expect(screen.getByText("Non enregistré")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Enregistrement impossible");
  });

  it("updates the indicator at most once per second", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    mockMatchMedia(true);
    const storage = memoryStorage();
    const store = createAppStore(storage);
    renderShell(store);

    act(() => store.dispatch({ type: "cv/setSummary", value: "a" }));
    expect(screen.getByText("Enregistré dans ce navigateur")).toBeInTheDocument();

    storage.failWrites = true;
    act(() => store.dispatch({ type: "cv/setSummary", value: "ab" }));
    expect(screen.getByText("Enregistré dans ce navigateur")).toBeInTheDocument();
    expect(screen.queryByText("Non enregistré")).toBeNull();

    act(() => vi.advanceTimersByTime(999));
    expect(screen.getByText("Enregistré dans ce navigateur")).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(1));
    expect(screen.getByText("Non enregistré")).toBeInTheDocument();
  });
});

describe("AppShell — global banners", () => {
  it("shows the corrupt banner through Alert with a Fermer action and dismisses it", () => {
    mockMatchMedia(true);
    const storage = memoryStorage({ [PERSISTENCE_KEY]: "{not json" });
    const store = createAppStore(storage);
    renderShell(store);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Données réinitialisées");
    expect(alert).toHaveTextContent(
      "Les données enregistrées dans ce navigateur étaient illisibles : l'application repart d'un CV vide et sans offre.",
    );
    fireEvent.click(within(alert).getByRole("button", { name: "Fermer" }));

    expect(screen.queryByText("Données réinitialisées")).toBeNull();
    expect(store.getState().persistence.corruptDismissed).toBe(true);
  });
});

describe("AppShell — assistant placement", () => {
  it("collapses and expands the docked assistant while keeping focus", () => {
    mockMatchMedia(true);
    renderShell(seededStore(fullCv(), null));

    fireEvent.click(screen.getByRole("button", { name: "Masquer l'assistant" }));

    const show = screen.getByRole("button", { name: "Afficher l'assistant" });
    expect(show).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Masquer l'assistant" })).toBeNull();

    fireEvent.click(show);
    expect(screen.getByRole("button", { name: "Masquer l'assistant" })).toHaveFocus();
  });

  it("opens the assistant as a drawer below 1280 px and closes it with Escape", () => {
    mockMatchMedia(false);
    renderShell(seededStore(fullCv(), null));

    const openButton = screen.getByRole("button", { name: "Assistant" });
    expect(openButton).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("button", { name: "Masquer l'assistant" })).toBeNull();

    fireEvent.click(openButton);

    const hide = screen.getByRole("button", { name: "Masquer l'assistant" });
    expect(hide).toHaveFocus();
    const dialog = screen.getByRole("dialog", { name: "Assistant" });
    expect(dialog).toBeInTheDocument();

    fireEvent.keyDown(dialog, { key: "Escape" });

    expect(screen.queryByRole("dialog", { name: "Assistant" })).toBeNull();
    expect(screen.getByRole("button", { name: "Assistant" })).toHaveFocus();
  });

  it("makes the page background inert while the drawer is open", () => {
    mockMatchMedia(false);
    renderShell(seededStore(fullCv(), null));

    const workspace = document.getElementById("workspace");
    expect(workspace).not.toHaveAttribute("inert");

    fireEvent.click(screen.getByRole("button", { name: "Assistant" }));
    expect(workspace).toHaveAttribute("inert");

    fireEvent.keyDown(screen.getByRole("dialog", { name: "Assistant" }), { key: "Escape" });
    expect(workspace).not.toHaveAttribute("inert");
  });

  it("traps focus inside the open drawer", () => {
    mockMatchMedia(false);
    renderShell(seededStore(fullCv(), null));

    fireEvent.click(screen.getByRole("button", { name: "Assistant" }));

    const hide = screen.getByRole("button", { name: "Masquer l'assistant" });
    const message = screen.getByRole("button", { name: "Message" });
    expect(hide).toHaveFocus();

    // jsdom does not implement native Tab navigation: move the focus to the
    // last focusable, then check the trap wraps in both directions.
    message.focus();
    fireEvent.keyDown(message, { key: "Tab" });
    expect(hide).toHaveFocus();

    fireEvent.keyDown(hide, { key: "Tab", shiftKey: true });
    expect(message).toHaveFocus();
  });
});
