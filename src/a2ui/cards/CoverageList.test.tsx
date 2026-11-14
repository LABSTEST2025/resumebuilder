import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CoverageList } from "./CoverageList";
import { CoverageRow } from "./CoverageRow";

afterEach(cleanup);

describe("CoverageList", () => {
  it("renders a titled bullet list of coverage rows", () => {
    render(
      <CoverageList
        heading="Compétences requises"
        emptyText="Aucune compétence requise identifiée."
        items={[
          <CoverageRow key="react" label="React" status="covered" />,
          <CoverageRow key="k8s" label="Kubernetes" status="missing" />,
        ]}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 4, name: "Compétences requises" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("list")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByText("React")).toBeInTheDocument();
    expect(screen.getByText("Kubernetes")).toBeInTheDocument();
  });

  it("shows the empty text instead of an empty list", () => {
    render(
      <CoverageList
        heading="Compétences appréciées"
        emptyText="Aucune compétence appréciée identifiée."
        items={[]}
      />,
    );

    expect(screen.getByText("Aucune compétence appréciée identifiée.")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});
