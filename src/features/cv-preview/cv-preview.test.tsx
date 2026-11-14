import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import cvFullJson from "../../../contracts/fixtures/cv-full.json";
import { createEmptyCv } from "../../domain/cv/empty";
import { Cv } from "../../domain/cv/schema";
import { AppStoreProvider, useAppDispatch } from "../../state/hooks";
import { PERSISTENCE_KEY, type StorageLike } from "../../state/persistence";
import { createAppStore } from "../../state/store";
import { CvPreview } from "./cv-preview";
import { EMPTY_PREVIEW_TEXT, EXPORT_EMPTY_TEXT, EXPORT_ERROR_TEXT } from "./texts";

// `next/font/local` is a build-time macro: return a stable CSS variable in tests.
vi.mock("next/font/local", () => ({
  default: () => ({ className: "cv-font", variable: "cv-font" }),
}));

function fullCv(): Cv {
  return Cv.parse(cvFullJson);
}

function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}

function renderPreview(cv: Cv) {
  const storage = memoryStorage({
    [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv, offer: null }),
  });
  return render(
    <AppStoreProvider store={createAppStore(storage)}>
      <CvPreview />
    </AppStoreProvider>,
  );
}

function SummaryEditor() {
  const dispatch = useAppDispatch();
  return (
    <button type="button" onClick={() => dispatch({ type: "cv/setSummary", value: "Nouveau résumé" })}>
      Modifier
    </button>
  );
}

function SummaryProposal() {
  const dispatch = useAppDispatch();
  return (
    <button
      type="button"
      onClick={() =>
        dispatch({
          type: "proposal/accept",
          proposal: {
            proposalId: "proposal-1",
            target: "summary",
            before: "",
            after: "Résumé proposé",
          },
        })
      }
    >
      Accepter
    </button>
  );
}

const originalCreateObjectURL = URL.createObjectURL;
const originalRevokeObjectURL = URL.revokeObjectURL;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (originalCreateObjectURL === undefined) {
    Reflect.deleteProperty(URL, "createObjectURL");
  } else {
    Object.defineProperty(URL, "createObjectURL", {
      value: originalCreateObjectURL,
      configurable: true,
    });
  }
  if (originalRevokeObjectURL === undefined) {
    Reflect.deleteProperty(URL, "revokeObjectURL");
  } else {
    Object.defineProperty(URL, "revokeObjectURL", {
      value: originalRevokeObjectURL,
      configurable: true,
    });
  }
});

describe("CvPreview", () => {
  it("disables the export and explains why when the CV is empty (UX §4.1.4)", () => {
    renderPreview(createEmptyCv());

    expect(screen.getByRole("button", { name: "Exporter en PDF" })).toBeDisabled();
    expect(screen.getByText(EXPORT_EMPTY_TEXT)).toBeInTheDocument();
    expect(screen.getByText(EMPTY_PREVIEW_TEXT)).toBeInTheDocument();
    expect(screen.getByText("Page 1 sur 1")).toBeInTheDocument();
  });

  it("shows the page count and the rendered CV", () => {
    renderPreview(fullCv());

    expect(screen.getByRole("heading", { name: "Aperçu A4" })).toBeInTheDocument();
    expect(screen.getByText("1 page")).toBeInTheDocument();
    expect(screen.getByText("Page 1 sur 1")).toBeInTheDocument();
    expect(screen.queryByText(EMPTY_PREVIEW_TEXT)).toBeNull();
    expect(screen.getByRole("button", { name: "Exporter en PDF" })).toBeEnabled();
  });

  it("updates the sheet when the store changes, without a reload (FR9)", () => {
    const storage = memoryStorage({
      [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv: createEmptyCv(), offer: null }),
    });
    render(
      <AppStoreProvider store={createAppStore(storage)}>
        <SummaryEditor />
        <CvPreview />
      </AppStoreProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Modifier" }));

    expect(screen.getAllByText("Nouveau résumé").length).toBeGreaterThan(0);
    expect(screen.queryByText(EMPTY_PREVIEW_TEXT)).toBeNull();
  });

  it("highlights the accepted block for 2 s (FR23)", () => {
    vi.useFakeTimers();
    const storage = memoryStorage({
      [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv: createEmptyCv(), offer: null }),
    });
    render(
      <AppStoreProvider store={createAppStore(storage)}>
        <SummaryProposal />
        <CvPreview />
      </AppStoreProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Accepter" }));

    expect(screen.getByText("Résumé proposé")).toHaveClass("cv-highlight");

    act(() => {
      vi.advanceTimersByTime(2000);
    });

    expect(screen.getByText("Résumé proposé")).not.toHaveClass("cv-highlight");
  });

  it("downloads the PDF blob and reports the file name", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([37, 80, 68, 70]), {
        status: 200,
        headers: { "content-type": "application/pdf" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const createObjectURL = vi.fn(() => "blob:cv");
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, "createObjectURL", { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, "revokeObjectURL", { value: revokeObjectURL, configurable: true });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    renderPreview(fullCv());
    fireEvent.click(screen.getByRole("button", { name: "Exporter en PDF" }));

    expect(await screen.findByText("PDF téléchargé : CV-Camille-Martin.pdf")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/cv/pdf",
      expect.objectContaining({ method: "POST" }),
    );
    expect(createObjectURL).toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:cv");
    expect(click).toHaveBeenCalled();
  });

  it("shows the error text when the route fails (UX §4.1.4)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 500 })));

    renderPreview(fullCv());
    fireEvent.click(screen.getByRole("button", { name: "Exporter en PDF" }));

    expect(await screen.findByText(EXPORT_ERROR_TEXT)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Exporter en PDF" })).toBeEnabled();
  });
});
