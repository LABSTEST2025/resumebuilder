import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Alert, Button } from "./index";

afterEach(cleanup);

describe("Alert", () => {
  it("announces the title and the follow-up sentence", () => {
    render(
      <Alert title="Site injoignable">
        Vérifiez l&apos;adresse ou collez le texte de l&apos;offre ci-dessous.
      </Alert>,
    );

    const alert = screen.getByRole("alert");
    expect(within(alert).getByText("Site injoignable")).toBeInTheDocument();
    expect(
      within(alert).getByText("Vérifiez l'adresse ou collez le texte de l'offre ci-dessous."),
    ).toBeInTheDocument();
  });

  it("renders an action next to the message", () => {
    render(
      <Alert
        variant="info"
        title="Données réinitialisées"
        action={<Button variant="secondary">Fermer</Button>}
      >
        Les données enregistrées dans ce navigateur étaient illisibles.
      </Alert>,
    );

    expect(screen.getByRole("button", { name: "Fermer" })).toBeInTheDocument();
  });

  it("keeps the exclamation mark decorative", () => {
    render(<Alert title="Modèle non configuré">Définissez OPENROUTER_API_KEY.</Alert>);

    const alert = screen.getByRole("alert");
    expect(alert.querySelector('[aria-hidden="true"]')).toHaveTextContent("!");
  });
});
