import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { IconButton } from "./index";

afterEach(cleanup);

describe("IconButton", () => {
  it("requires an accessible label and exposes it as the tooltip", () => {
    render(<IconButton label="Supprimer : Projet n° 2">×</IconButton>);
    const button = screen.getByRole("button", { name: "Supprimer : Projet n° 2" });

    expect(button).toHaveAccessibleName("Supprimer : Projet n° 2");
    expect(button).toHaveAttribute("aria-label", "Supprimer : Projet n° 2");
    expect(button).toHaveAttribute("title", "Supprimer : Projet n° 2");
  });

  it("keeps the glyph out of the accessible name", () => {
    render(<IconButton label="Monter : Expérience 1">↑</IconButton>);
    expect(screen.getByRole("button", { name: "Monter : Expérience 1" })).toHaveTextContent("↑");
  });

  it("is reachable and operable with the keyboard", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <IconButton label="Descendre : Expérience 1" onClick={onClick}>
        ↓
      </IconButton>,
    );
    const button = screen.getByRole("button", { name: "Descendre : Expérience 1" });

    await user.tab();
    expect(button).toHaveFocus();

    await user.keyboard("[Space]");
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
