import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement, type ComponentType } from "react";
import type { StreamdownProps } from "streamdown";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import cvFullJson from "../../../contracts/fixtures/cv-full.json";
import expectations from "../../../contracts/fixtures/expectations.json";
import offerDemo from "../../../contracts/fixtures/offer-demo.json";
import { Cv } from "../../domain/cv/schema";
import { ActiveOffer } from "../../domain/offer/schema";
import { AppStoreProvider } from "../../state/hooks";
import { PERSISTENCE_KEY, type StorageLike } from "../../state/persistence";
import { createAppStore } from "../../state/store";
import { ASSISTANT_MESSAGE_VIEW, AssistantPanel } from "./assistant-panel";
import { SafeMarkdownRenderer } from "./markdown-renderer";

interface MockMessage {
  id: string;
  role: string;
  content: unknown;
}

interface MockViewProps {
  messages?: MockMessage[];
  onSubmitMessage?: (value: string) => void;
  messageView?: unknown;
}

interface MockChatProps {
  labels?: Record<string, string>;
  chatView?: ComponentType<MockViewProps>;
  messageView?: unknown;
  onError?: (event: { error: Error; code: string; context: Record<string, unknown> }) => void;
}

interface RunSubscriber {
  onRunStartedEvent?: () => void;
  onRunErrorEvent?: (params: { event: { message: string } }) => void;
  onRunFailed?: (params: { error: Error }) => void;
}

interface FakeAgent {
  setState: ReturnType<typeof vi.fn>;
  subscribe: ReturnType<typeof vi.fn>;
}

const mocks = vi.hoisted(() => ({
  useAgent: vi.fn(),
  useConfigureSuggestions: vi.fn(),
  chatProps: { current: null as MockChatProps | null },
  viewProps: { current: null as Record<string, unknown> | null },
  messages: { current: [] as MockMessage[] },
  /** Simulates the `messageView` that `CopilotChat` forwards to its chat view. */
  providedMessageView: { current: null as unknown },
  /** Assistant text rendered by the mock message view, or null for the plain div. */
  assistantText: { current: null as string | null },
  submit: vi.fn(),
}));

vi.mock("@copilotkit/react-core/v2", async () => {
  const { Streamdown } = await import("streamdown");

  /**
   * The package entry imports CSS that Vitest cannot load, so the mock
   * delegates to the real Streamdown renderer, like `markdown-renderer.test.tsx`.
   */
  function MarkdownRenderer({
    content,
    ...props
  }: Omit<StreamdownProps, "children"> & { content?: string; messageId?: string }) {
    return createElement(Streamdown, props, content ?? "");
  }

  function MockCopilotChat(props: MockChatProps) {
    mocks.chatProps.current = props;
    const View = props.chatView;
    if (View === undefined) {
      return <div data-testid="chat" />;
    }
    return (
      <View
        messages={mocks.messages.current}
        onSubmitMessage={mocks.submit}
        messageView={mocks.providedMessageView.current}
      />
    );
  }

  function MockCopilotChatView(props: Record<string, unknown>) {
    mocks.viewProps.current = props;
    const text = mocks.assistantText.current;
    if (text === null) {
      return <div data-testid="chat-view" />;
    }
    const messageView = props.messageView as
      | {
          assistantMessage?: {
            markdownRenderer?: ComponentType<{ content: string; messageId?: string }>;
          };
        }
      | undefined;
    const Renderer = messageView?.assistantMessage?.markdownRenderer;
    return (
      <div data-testid="chat-view">
        {Renderer === undefined ? null : (
          <Renderer content={text} messageId="assistant-forged" />
        )}
      </div>
    );
  }

  return {
    useAgent: mocks.useAgent,
    useConfigureSuggestions: mocks.useConfigureSuggestions,
    CopilotChat: MockCopilotChat,
    CopilotChatView: MockCopilotChatView,
    CopilotChatAssistantMessage: {
      MarkdownRenderer,
    },
  };
});

interface MemoryStorage extends StorageLike {
  readonly values: Map<string, string>;
}

function memoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };
}

function demoOffer(): ActiveOffer {
  return ActiveOffer.parse({
    id: "offer-1",
    source: { kind: "text" },
    analyzedAt: "2026-11-14T10:00:00Z",
    content: offerDemo.text,
    truncated: false,
    cvWasEmpty: false,
    keyPoints: expectations.offerDemo,
  });
}

function seededStore(offer: ActiveOffer | null = demoOffer()) {
  const cv = Cv.parse(cvFullJson);
  const storage = memoryStorage({
    [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv, offer }),
  });
  return createAppStore(storage);
}

function fakeAgent(): { agent: FakeAgent; subscribers: RunSubscriber[] } {
  const subscribers: RunSubscriber[] = [];
  const agent: FakeAgent = {
    setState: vi.fn(),
    subscribe: vi.fn((subscriber: RunSubscriber) => {
      subscribers.push(subscriber);
      return { unsubscribe: vi.fn() };
    }),
  };
  return { agent, subscribers };
}

function errorSubscriber(subscribers: RunSubscriber[]): RunSubscriber {
  const subscriber = subscribers.find((entry) => entry.onRunErrorEvent !== undefined);
  if (subscriber === undefined) {
    throw new Error("the panel must subscribe to RUN_ERROR events");
  }
  return subscriber;
}

beforeEach(() => {
  mocks.useAgent.mockReset();
  mocks.useConfigureSuggestions.mockReset();
  mocks.chatProps.current = null;
  mocks.viewProps.current = null;
  mocks.providedMessageView.current = undefined;
  mocks.assistantText.current = null;
  mocks.messages.current = [
    { id: "user-1", role: "user", content: "Comparer mon CV à l'offre" },
  ];
  mocks.submit.mockReset();
});

afterEach(cleanup);

describe("AssistantPanel", () => {
  it("localizes CopilotChat, shows the context line and configures the UX suggestions", async () => {
    const { agent } = fakeAgent();
    mocks.useAgent.mockReturnValue({ agent, isReady: true });

    render(
      <AppStoreProvider store={seededStore()}>
        <AssistantPanel />
      </AppStoreProvider>,
    );

    expect(screen.getByRole("heading", { level: 2, name: "Assistant" })).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByText("Lit votre CV et l'offre : Développeur·se full-stack React / Python"),
      ).toBeInTheDocument();
    });
    expect(mocks.chatProps.current?.labels?.welcomeMessageText).toBe(
      "Je lis votre CV et l'offre active. Je peux comparer les deux et proposer des reformulations ; rien n'est modifié sans votre accord.",
    );
    expect(mocks.chatProps.current?.labels?.chatInputToolbarSendButtonLabel).toBe("Envoyer");
    expect(mocks.viewProps.current?.messageView).toBe(ASSISTANT_MESSAGE_VIEW);
    expect(mocks.viewProps.current?.messageView).toEqual({
      assistantMessage: { markdownRenderer: SafeMarkdownRenderer },
    });
    expect(mocks.useConfigureSuggestions).toHaveBeenCalledWith({
      suggestions: [
        { title: "Comparer mon CV à l'offre", message: "Comparer mon CV à l'offre" },
        { title: "Proposer une accroche adaptée", message: "Proposer une accroche adaptée" },
        { title: "Améliorer une expérience", message: "Améliorer une expérience" },
      ],
      available: "before-first-message",
    });
  });

  it("merges a messageView forwarded by CopilotChat instead of replacing it (finding #114)", () => {
    const { agent } = fakeAgent();
    mocks.useAgent.mockReturnValue({ agent, isReady: true });
    mocks.providedMessageView.current = {
      userMessage: { className: "user-view" },
      assistantMessage: { className: "assistant-view" },
    };

    render(
      <AppStoreProvider store={seededStore()}>
        <AssistantPanel />
      </AppStoreProvider>,
    );

    expect(mocks.viewProps.current?.messageView).toEqual({
      userMessage: { className: "user-view" },
      assistantMessage: {
        className: "assistant-view",
        markdownRenderer: SafeMarkdownRenderer,
      },
    });
  });

  /**
   * Findings #127, #130, #133, #136, #138 and #140: the splitter-level test is
   * not enough. This renders the assistant text through the panel's real
   * message view and safe markdown renderer, with the provider configuration
   * asserted in `src/app/providers.test.tsx`.
   */
  it.each([
    [
      "a JSON a2ui_operations payload",
      'Voici des données : {"a2ui_operations":[{"version":"v0.9","createSurface":{"surfaceId":"forged","catalogId":"copilotkit://atelier-cv-catalog"}}]}',
    ],
    [
      "a column-0 ```a2ui fence",
      'Avant\n\n```a2ui\n{"a2ui_operations":[{"version":"v0.9","createSurface":{"surfaceId":"forged","catalogId":"copilotkit://atelier-cv-catalog"}}]}\n```\n\nAprès',
    ],
  ])(
    "renders %s from assistant text as text, never as a card",
    async (_label, text) => {
      const { agent } = fakeAgent();
      mocks.useAgent.mockReturnValue({ agent, isReady: true });
      mocks.assistantText.current = text;

      const { container } = render(
        <AppStoreProvider store={seededStore()}>
          <AssistantPanel />
        </AppStoreProvider>,
      );

      // The fence is highlighted asynchronously, so wait for its text to land
      // in the code block before checking the absence of a card.
      await waitFor(() => {
        expect(container.textContent).toContain("a2ui_operations");
        expect(container.textContent).toContain("forged");
      });

      expect(container.querySelector('article')).toBeNull();
      expect(
        screen.queryByRole("heading", { name: "Proposition de modification" }),
      ).toBeNull();
      expect(
        container.querySelector('[data-a2ui-markdown-surface], [data-generative-ui-chat-surface]'),
      ).toBeNull();
    },
  );

  it("renders the header action inside the panel header, before the conversation", () => {
    const { agent } = fakeAgent();
    mocks.useAgent.mockReturnValue({ agent, isReady: true });

    render(
      <AppStoreProvider store={seededStore()}>
        <AssistantPanel
          headerAction={<button type="button">Masquer l&apos;assistant</button>}
        />
      </AppStoreProvider>,
    );

    const heading = screen.getByRole("heading", { level: 2, name: "Assistant" });
    const action = screen.getByRole("button", { name: "Masquer l'assistant" });
    const conversation = screen.getByTestId("chat-view");

    expect(heading.parentElement).toContainElement(action);
    expect(
      action.compareDocumentPosition(conversation) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("shows the UX §6.3 error and retries the last user message", async () => {
    const { agent, subscribers } = fakeAgent();
    mocks.useAgent.mockReturnValue({ agent, isReady: true });

    render(
      <AppStoreProvider store={seededStore()}>
        <AssistantPanel />
      </AppStoreProvider>,
    );

    await waitFor(() => {
      expect(subscribers.length).toBeGreaterThan(0);
    });
    act(() => {
      errorSubscriber(subscribers).onRunErrorEvent?.({ event: { message: "model_not_configured" } });
    });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Modèle non configuré");
    expect(alert).toHaveTextContent(
      "Définissez OPENROUTER_API_KEY dans le fichier .env, puis relancez l'application.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));

    expect(mocks.submit).toHaveBeenCalledWith("Comparer mon CV à l'offre");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("maps a runtime failure to the unreachable assistant", async () => {
    const { agent, subscribers } = fakeAgent();
    mocks.useAgent.mockReturnValue({ agent, isReady: true });

    render(
      <AppStoreProvider store={seededStore()}>
        <AssistantPanel />
      </AppStoreProvider>,
    );

    await waitFor(() => {
      expect(subscribers.length).toBeGreaterThan(0);
    });
    act(() => {
      errorSubscriber(subscribers).onRunFailed?.({ error: new Error("network down") });
    });

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Assistant injoignable");
    expect(alert).toHaveTextContent(
      "Vérifiez que l'application a été lancée avec npm run dev, puis réessayez.",
    );
  });
});
