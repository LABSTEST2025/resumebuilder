import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { Field } from "./index";

afterEach(cleanup);

describe("Field", () => {
  it("links its label, hint and message to the control", () => {
    render(
      <Field
        label="Email"
        hint="Ex. : camille@example.fr"
        message="Adresse email incomplète"
        messageTone="error"
      >
        <input type="email" />
      </Field>,
    );

    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription(/Ex\. : camille@example\.fr/);
    expect(input).toHaveAccessibleDescription(/Adresse email incomplète/);
  });

  it("keeps a warning non-invalid and leaves it unmarked by default", () => {
    render(
      <Field label="Lien (facultatif)" message="L'adresse doit commencer par http:// ou https://">
        <input type="url" />
      </Field>,
    );

    expect(screen.getByLabelText("Lien (facultatif)")).not.toHaveAttribute("aria-invalid");
  });

  it("uses an explicit id when provided", () => {
    render(
      <Field label="Nom complet" id="full-name">
        <input />
      </Field>,
    );

    expect(screen.getByLabelText("Nom complet")).toHaveAttribute("id", "full-name");
  });

  it("preserves the control id and description already set by the caller", () => {
    render(
      <Field label="Téléphone" hint="Format libre">
        <input id="phone" aria-describedby="phone-extra" />
      </Field>,
    );

    const input = screen.getByLabelText("Téléphone");
    expect(input).toHaveAttribute("id", "phone");
    expect(input.getAttribute("aria-describedby")).toContain("phone-extra");
    expect(input.getAttribute("aria-describedby")).toContain("phone-hint");
  });

  it("is reachable and editable with the keyboard", async () => {
    const user = userEvent.setup();
    render(
      <Field label="Ville">
        <input />
      </Field>,
    );
    const input = screen.getByLabelText("Ville");

    await user.tab();
    expect(input).toHaveFocus();

    await user.type(input, "Lyon");
    expect(input).toHaveValue("Lyon");
  });
});
