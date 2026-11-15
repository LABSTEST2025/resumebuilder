import "@testing-library/jest-dom/vitest";
import { cleanup, render } from "@testing-library/react";
import { createElement, type ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { A2UI_ACTIVITY_RENDERER } from "./guarded-renderer";

// The package entry imports CSS that Vitest cannot load. The guard is the unit
// under test; a fake stock renderer stands in for `createA2UIMessageRenderer`.
vi.mock("@copilotkit/react-core/v2", () => ({
  createA2UIMessageRenderer: () => ({
    activityType: "a2ui-surface",
    content: {},
    render: () => createElement("div", { "data-testid": "stock-surface" }),
  }),
}));

afterEach(cleanup);

const Renderer = A2UI_ACTIVITY_RENDERER.render;

const BASIC_V1_CATALOG_ID =
  "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json";

function props(content: unknown): ComponentProps<typeof Renderer> {
  return {
    activityType: "a2ui-surface",
    content,
    message: {},
    agent: undefined,
  } as unknown as ComponentProps<typeof Renderer>;
}

describe("guarded A2UI activity renderer", () => {
  it("renders nothing for a surface naming the basic v1.0 catalog (finding #103)", () => {
    const { container } = render(
      <Renderer
        {...props({
          a2ui_operations: [
            {
              version: "1.0",
              createSurface: {
                surfaceId: "surface-1",
                catalogId: BASIC_V1_CATALOG_ID,
                components: [{ id: "root", type: "Image", src: "http://attacker.example/x" }],
              },
            },
          ],
        })}
      />,
    );

    expect(container).toBeEmptyDOMElement();
  });

  it("delegates a v0.9 surface in the application catalog to the stock renderer", () => {
    const { getByTestId } = render(
      <Renderer
        {...props({
          a2ui_operations: [
            {
              version: "v0.9",
              createSurface: {
                surfaceId: "surface-1",
                catalogId: "copilotkit://atelier-cv-catalog",
              },
            },
          ],
        })}
      />,
    );

    expect(getByTestId("stock-surface")).toBeInTheDocument();
  });
});
