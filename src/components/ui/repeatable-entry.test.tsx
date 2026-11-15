import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { RepeatableEntry } from "./index";
import type { RepeatableEntryHandle, RepeatableEntryLabels } from "./index";

afterEach(cleanup);

const LABELS: RepeatableEntryLabels = {
  moveUp: "Monter",
  moveDown: "Descendre",
  remove: "Supprimer",
  confirmQuestion: "Supprimer cette entrée ?",
  confirmRemove: "Supprimer définitivement",
  cancel: "Annuler",
};

const TITLE = "Développeuse full-stack, Lumen Santé";

function renderEntry(overrides: Partial<Parameters<typeof RepeatableEntry>[0]> = {}) {
  const onRemove = vi.fn();
  const onMoveUp = vi.fn();
  const onMoveDown = vi.fn();
  render(
    <RepeatableEntry
      title={TITLE}
      labels={LABELS}
      onRemove={onRemove}
      onMoveUp={onMoveUp}
      onMoveDown={onMoveDown}
      {...overrides}
    >
      <p>Poste</p>
    </RepeatableEntry>,
  );
  return { onRemove, onMoveUp, onMoveDown };
}

describe("RepeatableEntry", () => {
  it("asks for the inline confirmation before removing a non-empty entry", async () => {
    const user = userEvent.setup();
    const { onRemove } = renderEntry();

    await user.click(screen.getByRole("button", { name: `Supprimer : ${TITLE}` }));
    expect(onRemove).not.toHaveBeenCalled();
    expect(screen.getByText("Supprimer cette entrée ?")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Annuler" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Supprimer définitivement" }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Supprimer cette entrée ?")).not.toBeInTheDocument();
  });

  it("cancels the confirmation with Échap and keeps the focus on the remove button", async () => {
    const user = userEvent.setup();
    const { onRemove } = renderEntry();

    await user.click(screen.getByRole("button", { name: `Supprimer : ${TITLE}` }));
    await user.keyboard("{Escape}");

    expect(onRemove).not.toHaveBeenCalled();
    expect(screen.queryByText("Supprimer cette entrée ?")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: `Supprimer : ${TITLE}` })).toHaveFocus();
  });

  it("removes a blank entry without asking", async () => {
    const user = userEvent.setup();
    const { onRemove } = renderEntry({ isEmpty: true });

    await user.click(screen.getByRole("button", { name: `Supprimer : ${TITLE}` }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Supprimer cette entrée ?")).not.toBeInTheDocument();
  });

  it("exposes a focusable title and its move buttons through a ref", () => {
    const ref = createRef<RepeatableEntryHandle>();
    render(
      <RepeatableEntry
        ref={ref}
        title={TITLE}
        labels={LABELS}
        onRemove={vi.fn()}
        onMoveUp={vi.fn()}
        onMoveDown={vi.fn()}
      >
        <p>Poste</p>
      </RepeatableEntry>,
    );

    const title = ref.current?.title;
    expect(title).toHaveTextContent(TITLE);
    expect(title).toHaveAttribute("tabindex", "-1");
    title?.focus();
    expect(title).toHaveFocus();

    expect(ref.current?.moveUp).toBe(
      screen.getByRole("button", { name: `Monter : ${TITLE}` }),
    );
    expect(ref.current?.moveDown).toBe(
      screen.getByRole("button", { name: `Descendre : ${TITLE}` }),
    );
  });

  it("disables Monter on the first entry and Descendre on the last entry", () => {
    renderEntry({ isFirst: true, title: "Première" });
    renderEntry({ isLast: true, title: "Dernière" });

    expect(screen.getByRole("button", { name: "Monter : Première" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Descendre : Première" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Monter : Dernière" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Descendre : Dernière" })).toBeDisabled();
  });

  it("moves the entry with the keyboard", async () => {
    const user = userEvent.setup();
    const { onMoveUp, onMoveDown } = renderEntry();

    await user.tab();
    expect(screen.getByRole("button", { name: `Monter : ${TITLE}` })).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(onMoveUp).toHaveBeenCalledTimes(1);

    await user.tab();
    expect(screen.getByRole("button", { name: `Descendre : ${TITLE}` })).toHaveFocus();
    await user.keyboard("[Space]");
    expect(onMoveDown).toHaveBeenCalledTimes(1);
  });

  it("skips the disabled move buttons when tabbing on a single-entry list", async () => {
    const user = userEvent.setup();
    renderEntry({ isFirst: true, isLast: true });

    await user.tab();
    expect(screen.getByRole("button", { name: `Supprimer : ${TITLE}` })).toHaveFocus();
  });

  it("supports a controlled confirmation so the parent can keep one open at a time", async () => {
    const user = userEvent.setup();
    const onConfirmingChange = vi.fn();
    const onRemove = vi.fn();
    const { rerender } = render(
      <RepeatableEntry
        title={TITLE}
        labels={LABELS}
        onRemove={onRemove}
        onConfirmingChange={onConfirmingChange}
        confirming={false}
      >
        <p>Poste</p>
      </RepeatableEntry>,
    );

    await user.click(screen.getByRole("button", { name: `Supprimer : ${TITLE}` }));
    expect(onConfirmingChange).toHaveBeenCalledWith(true);
    expect(screen.queryByText("Supprimer cette entrée ?")).not.toBeInTheDocument();

    rerender(
      <RepeatableEntry
        title={TITLE}
        labels={LABELS}
        onRemove={onRemove}
        onConfirmingChange={onConfirmingChange}
        confirming
      >
        <p>Poste</p>
      </RepeatableEntry>,
    );
    expect(screen.getByRole("button", { name: "Annuler" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Annuler" }));
    expect(onConfirmingChange).toHaveBeenLastCalledWith(false);
    expect(onRemove).not.toHaveBeenCalled();
  });
});
