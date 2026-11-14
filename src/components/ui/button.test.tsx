import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Button } from "./index";

afterEach(cleanup);

describe("Button", () => {
  it("is reachable and operable with the keyboard", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Analyser l&apos;offre</Button>);
    const button = screen.getByRole("button", { name: "Analyser l'offre" });

    await user.tab();
    expect(button).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledTimes(1);

    await user.keyboard("[Space]");
    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("is a non-submitting button by default and can submit on demand", () => {
    const { rerender } = render(<Button>Annuler</Button>);
    expect(screen.getByRole("button", { name: "Annuler" })).toHaveAttribute("type", "button");

    rerender(<Button type="submit">Envoyer</Button>);
    expect(screen.getByRole("button", { name: "Envoyer" })).toHaveAttribute("type", "submit");
  });

  it("is disabled and marked busy while a task runs", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    render(
      <Button busy onClick={onClick}>
        Export en cours…
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Export en cours…" });

    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});
