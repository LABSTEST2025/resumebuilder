import "@testing-library/jest-dom/vitest";
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import type { StreamdownProps } from "streamdown";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SafeMarkdownRenderer } from "./markdown-renderer";

// `@copilotkit/react-core/v2` imports its CSS from the package entry, which
// Vitest cannot load. The renderer contract under test is the props it passes
// to Streamdown, so the mock delegates to the real Streamdown.
vi.mock("@copilotkit/react-core/v2", async () => {
  const { Streamdown } = await import("streamdown");

  function MarkdownRenderer({
    content,
    ...props
  }: Omit<StreamdownProps, "children"> & { content?: string }) {
    return createElement(Streamdown, props, content ?? "");
  }

  return { CopilotChatAssistantMessage: { MarkdownRenderer } };
});

afterEach(cleanup);

describe("SafeMarkdownRenderer", () => {
  it("drops a markdown image so no remote beacon can be requested (finding #111)", () => {
    const { container } = render(
      <SafeMarkdownRenderer content="![x](http://127.0.0.1:9/beacon?d=test%40example.org)" />,
    );

    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).not.toContain("127.0.0.1:9");
  });

  it("drops a raw HTML image because raw HTML is disabled", () => {
    const { container } = render(
      <SafeMarkdownRenderer content={'<img src="http://127.0.0.1:9/raw?d=1">'} />,
    );

    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).not.toContain("127.0.0.1:9");
  });

  it("still renders ordinary assistant text", () => {
    const { container } = render(<SafeMarkdownRenderer content="Voici **ma** proposition." />);

    expect(container.textContent).toContain("Voici");
    expect(container.textContent).toContain("proposition.");
  });
});
