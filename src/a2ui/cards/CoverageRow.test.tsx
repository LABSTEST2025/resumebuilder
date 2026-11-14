import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CoverageRow } from "./CoverageRow";

afterEach(cleanup);

describe("CoverageRow", () => {
  it("renders a covered skill with its text status", () => {
    render(
      <ul>
        <CoverageRow label="React" status="covered" />
      </ul>,
    );

    const row = screen.getByRole("listitem");
    expect(row).toHaveTextContent("React");
    expect(row).toHaveTextContent("Couverte");
    expect(row.querySelector('[aria-hidden="true"]')).toHaveTextContent("✓");
  });

  it("renders a missing skill with its text status", () => {
    render(
      <ul>
        <CoverageRow label="Kubernetes" status="missing" />
      </ul>,
    );

    const row = screen.getByRole("listitem");
    expect(row).toHaveTextContent("Kubernetes");
    expect(row).toHaveTextContent("Manquante");
    expect(row.querySelector('[aria-hidden="true"]')).toHaveTextContent("○");
  });

  it("falls back to a neutral row for an unexpected status", () => {
    render(
      <ul>
        <CoverageRow label="PostgreSQL" status="unknown" />
      </ul>,
    );

    const row = screen.getByRole("listitem");
    expect(row).toHaveTextContent("PostgreSQL");
    expect(row).not.toHaveTextContent("Couverte");
    expect(row).not.toHaveTextContent("Manquante");
  });
});
