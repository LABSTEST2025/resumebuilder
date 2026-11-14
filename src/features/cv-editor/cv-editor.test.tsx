import "@testing-library/jest-dom/vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createEmptyCv, createEmptyEntry } from "../../domain/cv/empty";
import type { Cv, Experience } from "../../domain/cv/schema";
import { AppStoreProvider } from "../../state/hooks";
import { PERSISTENCE_KEY, type StorageLike } from "../../state/persistence";
import { createAppStore } from "../../state/store";
import { CvEditor } from "./cv-editor";
import { EDITOR_ANNOUNCER_LABEL } from "./texts";

interface MemoryStorage extends StorageLike {
  values: Map<string, string>;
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

function makeCv(overrides: Partial<Cv> = {}): Cv {
  return { ...createEmptyCv(), ...overrides };
}

function experience(id: string, position: string, company: string): Experience {
  return {
    ...createEmptyEntry("experiences", id),
    position,
    company,
  };
}

function renderEditor(cv: Cv = makeCv()) {
  const storage = memoryStorage({
    [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv, offer: null }),
  });
  const store = createAppStore(storage);
  const dispatch = vi.spyOn(store, "dispatch");
  render(
    <AppStoreProvider store={store}>
      <CvEditor />
    </AppStoreProvider>,
  );
  dispatch.mockClear();
  return { store, dispatch };
}

function experiencesRegion(): HTMLElement {
  return screen.getByRole("region", { name: "Expériences" });
}

function announcer(): HTMLElement {
  return screen.getByRole("status", { name: EDITOR_ANNOUNCER_LABEL });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("CvEditor", () => {
  it("adds an entry at the end, focuses its first field and announces the add", async () => {
    const user = userEvent.setup();
    const { dispatch } = renderEditor();

    await user.click(screen.getByRole("button", { name: "Ajouter une expérience" }));

    expect(dispatch).toHaveBeenCalledWith({
      type: "cv/addEntry",
      section: "experiences",
      id: expect.any(String),
    });
    const region = experiencesRegion();
    await waitFor(() => expect(within(region).getByLabelText("Poste")).toHaveFocus());
    expect(within(region).getByLabelText("Poste")).toHaveValue("");
    expect(announcer()).toHaveTextContent("Expérience ajoutée.");
  });

  it("dispatches typed edits through the store actions", async () => {
    const user = userEvent.setup();
    const { dispatch } = renderEditor(
      makeCv({ experiences: [experience("exp-1", "Développeuse", "Lumen Santé")] }),
    );

    await user.type(screen.getByLabelText("Nom complet"), "Camille");
    expect(dispatch).toHaveBeenLastCalledWith({
      type: "cv/setPersonalField",
      field: "fullName",
      value: "Camille",
    });

    await user.type(screen.getByLabelText("Résumé / accroche"), "Profil");
    expect(dispatch).toHaveBeenLastCalledWith({ type: "cv/setSummary", value: "Profil" });

    const region = experiencesRegion();
    await user.type(within(region).getByLabelText("Poste"), " !");
    expect(dispatch).toHaveBeenLastCalledWith({
      type: "cv/updateEntry",
      section: "experiences",
      id: "exp-1",
      patch: { position: "Développeuse !" },
    });
  });

  it("asks for inline confirmation before removing a non-empty entry", async () => {
    const user = userEvent.setup();
    const { dispatch } = renderEditor(makeCv({ experiences: [experience("exp-1", "Première", "Alpha")] }));
    const region = experiencesRegion();

    await user.click(within(region).getByRole("button", { name: "Supprimer : Première, Alpha" }));
    expect(within(region).getByText("Supprimer cette entrée ?")).toBeInTheDocument();
    expect(within(region).getByRole("button", { name: "Annuler" })).toHaveFocus();
    expect(dispatch).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: "cv/removeEntry" }),
    );

    await user.click(within(region).getByRole("button", { name: "Supprimer définitivement" }));
    expect(dispatch).toHaveBeenCalledWith({
      type: "cv/removeEntry",
      section: "experiences",
      id: "exp-1",
    });
    expect(within(region).queryByText("Première, Alpha")).not.toBeInTheDocument();
  });

  it("focuses the next entry title after a confirmed removal", async () => {
    const user = userEvent.setup();
    renderEditor(
      makeCv({
        experiences: [
          experience("exp-1", "Première", "Alpha"),
          experience("exp-2", "Seconde", "Beta"),
        ],
      }),
    );

    const region = experiencesRegion();
    await user.click(within(region).getByRole("button", { name: "Supprimer : Première, Alpha" }));
    await user.click(within(region).getByRole("button", { name: "Supprimer définitivement" }));

    const nextTitle = within(region).getByRole("heading", { level: 3, name: "Seconde, Beta" });
    await waitFor(() => expect(nextTitle).toHaveFocus());
    expect(announcer()).toHaveTextContent("Entrée supprimée.");
  });

  it("focuses the previous entry title when the last entry is removed", async () => {
    const user = userEvent.setup();
    renderEditor(
      makeCv({
        experiences: [
          experience("exp-1", "Première", "Alpha"),
          experience("exp-2", "Seconde", "Beta"),
        ],
      }),
    );

    const region = experiencesRegion();
    await user.click(within(region).getByRole("button", { name: "Supprimer : Seconde, Beta" }));
    await user.click(within(region).getByRole("button", { name: "Supprimer définitivement" }));

    const previousTitle = within(region).getByRole("heading", { level: 3, name: "Première, Alpha" });
    await waitFor(() => expect(previousTitle).toHaveFocus());
  });

  it("focuses the section add button when the last entry is removed", async () => {
    const user = userEvent.setup();
    renderEditor(makeCv({ experiences: [experience("exp-1", "Première", "Alpha")] }));

    const region = experiencesRegion();
    await user.click(within(region).getByRole("button", { name: "Supprimer : Première, Alpha" }));
    await user.click(within(region).getByRole("button", { name: "Supprimer définitivement" }));

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Ajouter une expérience" })).toHaveFocus(),
    );
  });

  it("moves an entry with the keyboard, keeps focus on the used button and announces the position", async () => {
    const user = userEvent.setup();
    const { dispatch } = renderEditor(
      makeCv({
        experiences: [
          experience("exp-1", "Première", "Alpha"),
          experience("exp-2", "Seconde", "Beta"),
          experience("exp-3", "Troisième", "Gamma"),
        ],
      }),
    );

    const region = experiencesRegion();
    const down = within(region).getByRole("button", { name: "Descendre : Première, Alpha" });
    down.focus();
    await user.keyboard("{Enter}");

    expect(dispatch).toHaveBeenCalledWith({
      type: "cv/moveEntry",
      section: "experiences",
      id: "exp-1",
      direction: "down",
    });
    expect(announcer()).toHaveTextContent("Expérience déplacée en position 2 sur 3.");
    await waitFor(() =>
      expect(within(region).getByRole("button", { name: "Descendre : Première, Alpha" })).toHaveFocus(),
    );
    expect(within(region).getAllByLabelText("Poste").map((input) => (input as HTMLInputElement).value)).toEqual([
      "Seconde",
      "Première",
      "Troisième",
    ]);
  });

  it("moves focus to the sibling button when the used move button becomes disabled", async () => {
    const user = userEvent.setup();
    renderEditor(
      makeCv({
        experiences: [
          experience("exp-1", "Première", "Alpha"),
          experience("exp-2", "Seconde", "Beta"),
        ],
      }),
    );

    const region = experiencesRegion();
    const up = within(region).getByRole("button", { name: "Monter : Seconde, Beta" });
    up.focus();
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(within(region).getByRole("button", { name: "Descendre : Seconde, Beta" })).toHaveFocus(),
    );
    expect(within(region).getByRole("button", { name: "Monter : Seconde, Beta" })).toBeDisabled();
  });

  it("hides the end date when « En cours » is checked", async () => {
    const user = userEvent.setup();
    const { dispatch } = renderEditor(makeCv({ experiences: [experience("exp-1", "Première", "Alpha")] }));

    const region = experiencesRegion();
    expect(within(region).getByRole("group", { name: "Fin" })).toBeInTheDocument();

    await user.click(within(region).getByRole("checkbox", { name: "En cours" }));

    expect(within(region).queryByRole("group", { name: "Fin" })).not.toBeInTheDocument();
    expect(dispatch).toHaveBeenCalledWith({
      type: "cv/updateEntry",
      section: "experiences",
      id: "exp-1",
      patch: { current: true },
    });
  });

  it("warns without blocking when the end date precedes the start date", async () => {
    const user = userEvent.setup();
    renderEditor(makeCv({ experiences: [experience("exp-1", "Première", "Alpha")] }));

    const region = experiencesRegion();
    const start = within(region).getByRole("group", { name: "Début" });
    await user.selectOptions(within(start).getByLabelText("Mois"), "06");
    await user.selectOptions(within(start).getByLabelText("Année"), "2020");

    const end = within(region).getByRole("group", { name: "Fin" });
    await user.selectOptions(within(end).getByLabelText("Mois"), "01");
    await user.selectOptions(within(end).getByLabelText("Année"), "2019");

    expect(within(region).getByText("La date de fin précède la date de début.")).toBeInTheDocument();
  });

  it("highlights the accepted field for two seconds and announces the acceptance", () => {
    vi.useFakeTimers();
    const { store } = renderEditor(makeCv({ summary: "Avant" }));

    const summary = screen.getByLabelText("Résumé / accroche");
    act(() => {
      store.dispatch({
        type: "proposal/accept",
        proposal: {
          proposalId: "proposal-1",
          target: "summary",
          before: "Avant",
          after: "Après",
        },
      });
    });

    expect(summary).toHaveValue("Après");
    expect(summary).toHaveClass("bg-highlight");
    expect(announcer()).toHaveTextContent("Proposition acceptée : Résumé mis à jour.");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(summary).not.toHaveClass("bg-highlight");
  });

  it("keeps the highlight timer running when the CV changes during the two seconds", () => {
    vi.useFakeTimers();
    const { store } = renderEditor(makeCv({ summary: "Avant" }));
    const summary = screen.getByLabelText("Résumé / accroche");

    act(() => {
      store.dispatch({
        type: "proposal/accept",
        proposal: {
          proposalId: "proposal-1",
          target: "summary",
          before: "Avant",
          after: "Après",
        },
      });
    });
    expect(summary).toHaveClass("bg-highlight");

    // Typing in the highlighted field right after accepting must not cancel
    // the 2 s timer (UX §4.1.3 S1.after-accept, FR23).
    act(() => {
      store.dispatch({ type: "cv/setSummary", value: "Après, retouché" });
    });
    expect(summary).toHaveValue("Après, retouché");
    expect(summary).toHaveClass("bg-highlight");

    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(summary).not.toHaveClass("bg-highlight");
  });

  it("changes the live region even when two consecutive announcements are identical", async () => {
    const user = userEvent.setup();
    renderEditor();
    const add = screen.getByRole("button", { name: "Ajouter une expérience" });

    await user.click(add);
    const firstAnnouncement = announcer().textContent;
    expect(firstAnnouncement).toContain("Expérience ajoutée.");

    await user.click(add);
    expect(announcer()).toHaveTextContent("Expérience ajoutée.");
    expect(announcer().textContent).not.toBe(firstAnnouncement);
  });

  it("focuses each section heading from the « Aller à » navigation", async () => {
    const user = userEvent.setup();
    renderEditor();

    await user.click(screen.getByRole("link", { name: "Formations" }));

    expect(screen.getByRole("heading", { level: 2, name: "Formations" })).toHaveFocus();
  });
});
