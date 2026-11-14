import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { Tag } from "./index";

afterEach(cleanup);

describe("Tag", () => {
  it("renders its label", () => {
    render(<Tag>CDI</Tag>);
    expect(screen.getByText("CDI")).toBeInTheDocument();
  });

  it("uses the highlighter token for the highlight variant", () => {
    render(<Tag variant="highlight">React</Tag>);
    expect(screen.getByText("React")).toHaveClass("bg-highlight");
  });

  it("renders the ok and warn variants", () => {
    render(
      <>
        <Tag variant="ok">Couverte</Tag>
        <Tag variant="warn">Manquante</Tag>
      </>,
    );
    expect(screen.getByText("Couverte")).toHaveClass("text-ok");
    expect(screen.getByText("Manquante")).toHaveClass("text-warn");
  });
});
