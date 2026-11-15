import "@testing-library/jest-dom/vitest";
import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { catalog } from "@/a2ui/catalog";
import { ACTIVITY_RENDERERS, Providers } from "./providers";

const mocks = vi.hoisted(() => ({
  copilotProps: { current: null as Record<string, unknown> | null },
}));

/**
 * The package entry imports CSS that Vitest cannot load, so the provider is
 * replaced by a recorder. Everything else — the provider configuration and the
 * app store — is the real module.
 */
vi.mock("@copilotkit/react-core/v2", () => ({
  CopilotKit: (props: Record<string, unknown> & { children?: ReactNode }) => {
    mocks.copilotProps.current = props;
    return <div data-testid="copilot-provider">{props.children}</div>;
  },
  createA2UIMessageRenderer: () => ({
    activityType: "a2ui-surface",
    content: {},
    render: () => null,
  }),
}));

afterEach(cleanup);

function renderProviders() {
  return render(
    <Providers>
      <div>contenu</div>
    </Providers>,
  );
}

describe("Providers", () => {
  it("keeps the A2UI markdown transport disabled (findings #127, #130, #133, #136, #138, #140)", () => {
    renderProviders();

    const props = mocks.copilotProps.current;
    expect(props).not.toBeNull();
    // `generativeUI` is the only way to turn on the markdown transport, where a
    // column-0 ```a2ui fence in assistant text becomes a rendered card.
    expect(props).not.toHaveProperty("generativeUI");
    expect(props?.a2ui).toEqual({ catalog });
  });

  it("passes a module-level activity renderer list (finding #112)", () => {
    const { rerender } = renderProviders();
    const first = mocks.copilotProps.current?.renderActivityMessages;

    rerender(
      <Providers>
        <div>contenu</div>
      </Providers>,
    );

    expect(first).toBe(ACTIVITY_RENDERERS);
    expect(mocks.copilotProps.current?.renderActivityMessages).toBe(first);
  });
});
