import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { AppStoreProvider } from "../../state/hooks";
import { createAppStore } from "../../state/store";
import type { AppStore } from "../../state/types";
import { ProposalCard } from "./ProposalCard";

afterEach(cleanup);

function storeWithSummary(summary: string): AppStore {
  const store = createAppStore(null);
  store.dispatch({ type: "store/hydrate" });
  store.dispatch({ type: "cv/setSummary", value: summary });
  return store;
}

interface ProposalOverrides {
  target?: string;
  targetLabel?: string;
  kind?: string;
  before?: string;
  after?: string;
  beforeLines?: string[];
  afterLines?: string[];
}

function renderCard(store: AppStore, overrides: ProposalOverrides = {}) {
  return render(
    <AppStoreProvider store={store}>
      <ProposalCard
        proposalId="proposal-1"
        target={overrides.target ?? "summary"}
        targetLabel={overrides.targetLabel ?? "Résumé"}
        kind={overrides.kind ?? "text"}
        before={overrides.before ?? "Ancien résumé"}
        after={overrides.after ?? "Nouveau résumé"}
        beforeLines={overrides.beforeLines ?? []}
        afterLines={overrides.afterLines ?? []}
      />
    </AppStoreProvider>,
  );
}

describe("ProposalCard — pending", () => {
  it("shows « En attente » and both enabled buttons with accessible names", () => {
    renderCard(storeWithSummary("Ancien résumé"));

    expect(screen.getByText("En attente")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Accepter la proposition : Résumé" }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", { name: "Refuser la proposition : Résumé" }),
    ).toBeEnabled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("derives the target label from the CV target, not from the agent payload", () => {
    renderCard(storeWithSummary("Ancien résumé"), {
      targetLabel: "Libellé fourni par l'agent",
    });

    expect(screen.getByText("Résumé")).toBeInTheDocument();
    expect(screen.queryByText("Libellé fourni par l'agent")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Accepter la proposition : Résumé" }),
    ).toBeEnabled();
  });
});

describe("ProposalCard — accept", () => {
  it("updates the store, disables both buttons, announces and focuses the result", async () => {
    const user = userEvent.setup();
    const store = storeWithSummary("Ancien résumé");
    renderCard(store);

    const accept = screen.getByRole("button", {
      name: "Accepter la proposition : Résumé",
    });
    await user.click(accept);

    expect(store.getState().cv.summary).toBe("Nouveau résumé");
    expect(screen.getByText("✓ Acceptée")).toBeInTheDocument();
    expect(accept).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Refuser la proposition : Résumé" }),
    ).toBeDisabled();

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Le CV a été mis à jour.");
    expect(status).toHaveFocus();
  });

  it("applies a double click only once", async () => {
    const user = userEvent.setup();
    const store = storeWithSummary("Ancien résumé");
    let notifications = 0;
    store.subscribe(() => {
      notifications += 1;
    });
    renderCard(store);

    await user.dblClick(
      screen.getByRole("button", { name: "Accepter la proposition : Résumé" }),
    );

    expect(store.getState().cv.summary).toBe("Nouveau résumé");
    expect(store.getState().decisions["proposal-1"]).toBe("accepted");
    expect(notifications).toBe(1);
  });

  it("marks a proposal stale when the CV changed since, and keeps the CV unchanged", async () => {
    const user = userEvent.setup();
    const store = storeWithSummary("Ancien résumé");
    const cvBefore = store.getState().cv;
    renderCard(store, { before: "Un texte qui n'est plus là" });

    await user.click(
      screen.getByRole("button", { name: "Accepter la proposition : Résumé" }),
    );

    expect(store.getState().cv).toBe(cvBefore);
    expect(screen.getByText("Périmée")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Proposition périmée : le CV a changé depuis. Redemandez une proposition.",
    );
  });
});

describe("ProposalCard — refuse", () => {
  it("shows « Refusée » and leaves the CV strictly identical", async () => {
    const user = userEvent.setup();
    const store = storeWithSummary("Ancien résumé");
    const cvBefore = store.getState().cv;
    renderCard(store);

    await user.click(
      screen.getByRole("button", { name: "Refuser la proposition : Résumé" }),
    );

    expect(store.getState().cv).toBe(cvBefore);
    expect(screen.getByText("Refusée")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Le CV n'a pas changé.");
    expect(
      screen.getByRole("button", { name: "Accepter la proposition : Résumé" }),
    ).toBeDisabled();
  });
});

describe("ProposalCard — content rendering", () => {
  it("shows « (vide) » for empty text content", () => {
    renderCard(storeWithSummary("Ancien résumé"), { before: "", after: "   " });

    expect(screen.getAllByText("(vide)")).toHaveLength(2);
  });

  it("renders list content from the applied text, not from a divergent line payload", () => {
    renderCard(storeWithSummary("Ancien résumé"), {
      kind: "list",
      before: "Un\nDeux",
      after: "Trois\nQuatre",
      beforeLines: ["Ancien contenu non appliqué"],
      afterLines: ["Nouveau contenu non appliqué"],
    });

    const lists = screen.getAllByRole("list");
    expect(lists).toHaveLength(2);
    const beforeList = lists[0];
    const afterList = lists[1];
    if (!beforeList || !afterList) {
      throw new Error("Expected two lists");
    }
    expect(
      within(beforeList)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Un", "Deux"]);
    expect(
      within(afterList)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Trois", "Quatre"]);
    expect(screen.queryByText("Ancien contenu non appliqué")).not.toBeInTheDocument();
    expect(screen.queryByText("Nouveau contenu non appliqué")).not.toBeInTheDocument();
  });

  it("falls back to a neutral paragraph for an unexpected kind", () => {
    renderCard(storeWithSummary("Ancien résumé"), {
      kind: "table",
      before: "Avant texte",
      after: "Après texte",
    });

    expect(screen.getByText("Avant texte")).toBeInTheDocument();
    expect(screen.getByText("Après texte")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("renders HTML and script payloads as text, never as elements", () => {
    const payload = '<script>alert("x")</script><img src=x onerror="alert(1)">';
    const { container } = renderCard(storeWithSummary("Ancien résumé"), {
      after: payload,
    });

    expect(screen.getByText(payload)).toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });
});
