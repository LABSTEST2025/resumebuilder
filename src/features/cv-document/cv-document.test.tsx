import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import cvFullJson from "../../../contracts/fixtures/cv-full.json";
import { createEmptyCv } from "../../domain/cv/empty";
import { Cv } from "../../domain/cv/schema";
import { CvDocument } from "./cv-document";

function fullCv(): Cv {
  return Cv.parse(cvFullJson);
}

afterEach(() => {
  cleanup();
});

describe("CvDocument", () => {
  it("renders nothing for an empty CV (FR10)", () => {
    const { container } = render(<CvDocument cv={createEmptyCv()} />);

    expect(container.querySelector(".cv-document")?.textContent).toBe("");
    expect(screen.queryByRole("heading", { name: "Profil" })).toBeNull();
  });

  it("applies the UX §4.1.3 formats to every filled section", () => {
    render(<CvDocument cv={fullCv()} />);

    expect(screen.getByText("Camille Martin")).toBeInTheDocument();
    expect(screen.getAllByText("Développeuse full-stack").length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(
        "camille.martin@example.com | +33 6 12 34 56 78 | Lyon | LinkedIn : www.linkedin.com/in/camille-martin | GitHub : github.com/camille-martin",
      ),
    ).toBeInTheDocument();

    expect(screen.getByRole("heading", { name: "Profil" })).toBeInTheDocument();
    expect(screen.getByText("03/2021 – en cours")).toBeInTheDocument();
    expect(screen.getByText("09/2017 – 02/2021")).toBeInTheDocument();
    expect(screen.getByText("Lumen Santé, Lyon")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Développement de la plateforme de téléconsultation en React et TypeScript.",
      ),
    ).toBeInTheDocument();

    expect(screen.getByText("Diplôme d'ingénieur informatique")).toBeInTheDocument();
    expect(screen.getByText("Mention : Mention bien")).toBeInTheDocument();
    expect(screen.getByText("Langages", { selector: "strong" }).closest("p")).toHaveTextContent(
      "Langages : TypeScript, Python, SQL",
    );
    expect(
      screen.getByText("Français (langue maternelle), Anglais (C1)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Atelier CV – github.com/camille-martin/atelier-cv"),
    ).toBeInTheDocument();
  });

  it("omits empty sections and empty fields without orphan separators (FR10)", () => {
    const cv = Cv.parse({
      ...fullCv(),
      summary: "   ",
      projects: [],
      educations: [],
      personal: {
        ...fullCv().personal,
        phone: "",
        city: "",
        links: [...fullCv().personal.links, { id: "l1", label: "", url: "" }],
      },
    });

    render(<CvDocument cv={cv} />);

    expect(screen.queryByRole("heading", { name: "Profil" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Formations" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Projets" })).toBeNull();
    expect(screen.queryByText(/Atelier CV/)).toBeNull();
    expect(
      screen.getByText(
        "camille.martin@example.com | LinkedIn : www.linkedin.com/in/camille-martin | GitHub : github.com/camille-martin",
      ),
    ).toBeInTheDocument();
  });

  it("omits blank entries and partial dates (FR10)", () => {
    const cv = Cv.parse({
      ...fullCv(),
      educations: [],
      projects: [],
      experiences: [
        {
          id: "blank",
          position: "",
          company: "",
          location: "",
          start: { month: "", year: "" },
          end: { month: "", year: "" },
          current: false,
          description: "",
        },
        {
          id: "partial",
          position: "Poste sans mois",
          company: "",
          location: "",
          start: { month: "", year: "2021" },
          end: { month: "", year: "" },
          current: false,
          description: "",
        },
      ],
    });

    const { container } = render(<CvDocument cv={cv} />);

    expect(container.querySelectorAll(".cv-entry")).toHaveLength(1);
    expect(screen.getByText("Poste sans mois")).toBeInTheDocument();
    expect(screen.queryByText(/2021/)).toBeNull();
  });

  it("highlights only the block of the accepted proposal target (FR23)", () => {
    const cv = fullCv();
    const { container, rerender } = render(<CvDocument cv={cv} highlight="summary" />);

    expect(screen.getByText(cv.summary)).toHaveClass("cv-highlight");
    expect(container.querySelector(".cv-title")).not.toHaveClass("cv-highlight");

    rerender(<CvDocument cv={cv} highlight="title" />);

    expect(container.querySelector(".cv-title")).toHaveClass("cv-highlight");
    expect(screen.getByText(cv.summary)).not.toHaveClass("cv-highlight");

    const experienceId = cv.experiences[0]?.id ?? "";
    rerender(<CvDocument cv={cv} highlight={`experience:${experienceId}`} />);

    expect(container.querySelectorAll(".cv-bullet.cv-highlight")).toHaveLength(3);
    expect(container.querySelector(".cv-title")).not.toHaveClass("cv-highlight");
  });

  it("marks blocks and keep-with-next units for pagination (§7.8)", () => {
    const { container } = render(<CvDocument cv={fullCv()} />);

    expect(container.querySelectorAll("[data-block]").length).toBeGreaterThan(5);
    const experiencesHeading = screen.getByRole("heading", { name: "Expériences" });
    expect(experiencesHeading).toHaveAttribute("data-block");
    expect(experiencesHeading).toHaveAttribute("data-keep-with-next");
  });
});
