import { cleanup, fireEvent, render, renderHook, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import cvFullJson from "../../contracts/fixtures/cv-full.json";
import { Cv } from "../domain/cv/schema";
import { AppStoreProvider, useAppDispatch, useAppState } from "./hooks";
import { PERSISTENCE_KEY } from "./persistence";
import { createAppStore } from "./store";
import type { StorageLike } from "./persistence";

function fullCv(): Cv {
  return Cv.parse(cvFullJson);
}

interface MemoryStorage extends StorageLike {
  readonly values: Map<string, string>;
}

function memoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };
}

function Probe() {
  const hydrated = useAppState((state) => state.hydrated);
  const summary = useAppState((state) => state.cv.summary);
  const dispatch = useAppDispatch();
  return (
    <div>
      <span data-testid="hydrated">{String(hydrated)}</span>
      <span data-testid="summary">{summary}</span>
      <button type="button" onClick={() => dispatch({ type: "cv/setSummary", value: "Nouveau" })}>
        Modifier
      </button>
    </div>
  );
}

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("AppStoreProvider", () => {
  it("hydrates an injected store and exposes its state", () => {
    const cv = fullCv();
    const storage = memoryStorage({
      [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv, offer: null }),
    });

    render(
      <AppStoreProvider store={createAppStore(storage)}>
        <Probe />
      </AppStoreProvider>,
    );

    expect(screen.getByTestId("hydrated").textContent).toBe("true");
    expect(screen.getByTestId("summary").textContent).toBe(cv.summary);
  });

  it("re-renders subscribers after a dispatch", () => {
    const storage = memoryStorage({
      [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv: fullCv(), offer: null }),
    });

    render(
      <AppStoreProvider store={createAppStore(storage)}>
        <Probe />
      </AppStoreProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Modifier" }));

    expect(screen.getByTestId("summary").textContent).toBe("Nouveau");
    expect(storage.values.get(PERSISTENCE_KEY)).toContain("Nouveau");
  });

  it("creates its own store from window.localStorage", () => {
    const cv = fullCv();
    window.localStorage.setItem(
      PERSISTENCE_KEY,
      JSON.stringify({ schemaVersion: 1, cv, offer: null }),
    );

    render(
      <AppStoreProvider>
        <Probe />
      </AppStoreProvider>,
    );

    expect(screen.getByTestId("hydrated").textContent).toBe("true");
    expect(screen.getByTestId("summary").textContent).toBe(cv.summary);
  });
});

describe("store hooks outside the provider", () => {
  it("rejects useAppState without a provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useAppState((state) => state.hydrated))).toThrow(
      /AppStoreProvider/,
    );
  });

  it("rejects useAppDispatch without a provider", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => renderHook(() => useAppDispatch())).toThrow(/AppStoreProvider/);
  });
});
