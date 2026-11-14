import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { CoverageList } from "./CoverageList";
import { CoverageRow } from "./CoverageRow";
import { MatchCard } from "./MatchCard";

afterEach(cleanup);

function renderMatchCard(requiredCount = "5", coveredCount = "3") {
  return render(
    <MatchCard
      heading="Correspondance avec l'offre"
      subtitle="Développeur·se full-stack React / Python, Lumen Santé"
      summary={
        requiredCount === "0"
          ? "L'offre ne liste aucune compétence requise."
          : `${coveredCount} / ${requiredCount} compétences requises couvertes`
      }
      coveredCount={coveredCount}
      requiredCount={requiredCount}
      footer="Couverte : le terme apparaît dans votre CV. Calculée sur votre CV au moment de la demande."
      requiredList={
        <CoverageList
          heading="Compétences requises"
          emptyText="Aucune compétence requise identifiée."
          items={[
            <CoverageRow key="react" label="React" status="covered" />,
            <CoverageRow key="k8s" label="Kubernetes" status="missing" />,
          ]}
        />
      }
      preferredList={
        <CoverageList
          heading="Compétences appréciées"
          emptyText="Aucune compétence appréciée identifiée."
          items={[<CoverageRow key="docker" label="Docker" status="covered" />]}
        />
      }
    />,
  );
}

describe("MatchCard", () => {
  it("renders the heading, subtitle, counts and covered/missing rows", () => {
    const { container } = renderMatchCard();

    expect(
      screen.getByRole("heading", { level: 3, name: "Correspondance avec l'offre" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Développeur·se full-stack React / Python, Lumen Santé"),
    ).toBeInTheDocument();
    expect(screen.getByText("3 / 5 compétences requises couvertes")).toBeInTheDocument();
    expect(screen.getAllByText("Couverte")).toHaveLength(2);
    expect(screen.getByText("Manquante")).toBeInTheDocument();
    expect(screen.getByText("React")).toBeInTheDocument();
    expect(screen.getByText("Kubernetes")).toBeInTheDocument();
    expect(screen.getByText("Docker")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Couverte : le terme apparaît dans votre CV. Calculée sur votre CV au moment de la demande.",
      ),
    ).toBeInTheDocument();
    expect(container.querySelector('div[aria-hidden="true"]')).not.toBeNull();
  });

  it("omits the decorative bar when the offer lists no required skill", () => {
    const { container } = renderMatchCard("0", "0");

    expect(
      screen.getByText("L'offre ne liste aucune compétence requise."),
    ).toBeInTheDocument();
    expect(container.querySelector('div[aria-hidden="true"]')).toBeNull();
  });
});
