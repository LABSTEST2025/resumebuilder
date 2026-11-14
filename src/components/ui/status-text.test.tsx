import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { StatusText } from "./index";

afterEach(cleanup);

describe("StatusText", () => {
  it("announces a short status with a decorative icon", () => {
    render(<StatusText tone="ok">Enregistré dans ce navigateur</StatusText>);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Enregistré dans ce navigateur");
    expect(status.querySelector('[aria-hidden="true"]')).toHaveTextContent("●");
  });

  it("accepts a custom icon and omits it when null", () => {
    const { rerender } = render(<StatusText icon="✓">Couverte</StatusText>);
    expect(screen.getByRole("status").querySelector('[aria-hidden="true"]')).toHaveTextContent(
      "✓",
    );

    rerender(<StatusText icon={null}>Sans icône</StatusText>);
    expect(screen.getByRole("status").querySelector('[aria-hidden="true"]')).toBeNull();
  });

  it("does not announce a static label when live is false", () => {
    render(<StatusText live={false}>Couverte</StatusText>);

    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("Couverte")).toBeInTheDocument();
  });
});
