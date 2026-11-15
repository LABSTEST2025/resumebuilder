"use client";

import {
  CopilotChat,
  CopilotChatView,
  useAgent,
  useConfigureSuggestions,
  type CopilotChatViewProps,
} from "@copilotkit/react-core/v2";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { Alert, Button } from "../../components/ui";
import { useAppState } from "../../state/hooks";
import { assistantErrorMessage, mapRunErrorMessage, type AssistantErrorCode } from "./errors";
import { SafeMarkdownRenderer } from "./markdown-renderer";
import {
  ASSISTANT_CHAT_LABELS,
  ASSISTANT_SUGGESTIONS,
  ASSISTANT_TITLE,
  assistantContextLine,
  RETRY_LABEL,
} from "./texts";
import { useAgentStateSync } from "./use-agent-state-sync";

/** Welcome suggestions sent as user messages when clicked (UX §4.3.2). */
const SUGGESTIONS_CONFIG = {
  suggestions: ASSISTANT_SUGGESTIONS.map((text) => ({ title: text, message: text })),
  available: "before-first-message" as const,
};

interface AssistantErrorContextValue {
  error: AssistantErrorCode | null;
  clear: () => void;
}

const AssistantErrorContext = createContext<AssistantErrorContextValue | null>(null);

/** Text of a CopilotKit message, which may be a string or multimodal parts. */
function messageText(content: unknown): string {
  if (typeof content === "string") {
    return content;
  }
  if (!Array.isArray(content)) {
    return "";
  }
  return content
    .map((part: unknown) => {
      if (typeof part === "string") {
        return part;
      }
      if (typeof part === "object" && part !== null && "text" in part) {
        const text = (part as { text?: unknown }).text;
        return typeof text === "string" ? text : "";
      }
      return "";
    })
    .join("");
}

/** Last non-empty user message of the thread, used by « Réessayer ». */
function lastUserMessage(messages: CopilotChatViewProps["messages"]): string | null {
  for (let index = (messages?.length ?? 0) - 1; index >= 0; index -= 1) {
    const message = messages?.[index];
    if (message?.role !== "user") {
      continue;
    }
    const text = messageText(message.content);
    if (text.trim().length > 0) {
      return text;
    }
  }
  return null;
}

/**
 * Native `CopilotChatView` plus the S3 error block (UX §4.3.2). Keeping the
 * default view preserves the message list, input and A2UI cards; only the
 * error state is added, which the stock view does not render.
 *
 * Module-level and stable so switching the error on/off never remounts the
 * thread.
 */
function AssistantChatView(props: CopilotChatViewProps) {
  const context = useContext(AssistantErrorContext);
  const message = lastUserMessage(props.messages);
  const error = context?.error ?? null;
  const canRetry = message !== null && props.onSubmitMessage !== undefined;

  function retry() {
    if (message === null || props.onSubmitMessage === undefined) {
      return;
    }
    context?.clear();
    props.onSubmitMessage(message);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <CopilotChatView
        {...props}
        messageView={{ assistantMessage: { markdownRenderer: SafeMarkdownRenderer } }}
      />
      {error !== null ? (
        <div className="shrink-0 px-3 pb-3">
          <Alert
            variant="error"
            title={assistantErrorMessage(error).title}
            action={
              <Button variant="secondary" onClick={retry} disabled={!canRetry}>
                {RETRY_LABEL}
              </Button>
            }
          >
            {assistantErrorMessage(error).nextStep}
          </Alert>
        </div>
      ) : null}
    </div>
  );
}

export interface AssistantPanelProps {
  /**
   * Control rendered in the panel header, e.g. « Masquer l'assistant ». A slot
   * keeps the control in DOM order before the conversation, matching its
   * visual position (UX §4.0 / §7.2).
   */
  headerAction?: ReactNode;
}

/**
 * S3 — assistant panel (UX §4.3). Text, A2UI cards and suggestion inputs are
 * rendered by `CopilotChat`; this wrapper localizes it, adds the context line
 * and maps run errors to the French alert with a retry action.
 */
export function AssistantPanel({ headerAction }: AssistantPanelProps) {
  const { agent, isReady } = useAgent();
  const offer = useAppState((state) => state.offer);
  const [error, setError] = useState<AssistantErrorCode | null>(null);

  useAgentStateSync();
  useConfigureSuggestions(SUGGESTIONS_CONFIG);

  const reportError = useCallback((code: AssistantErrorCode) => {
    // A specific cause (missing key) wins over the generic runtime failure
    // that the same run can report afterwards.
    setError((current) => (code === "agent_unreachable" && current !== null ? current : code));
  }, []);

  useEffect(() => {
    if (!isReady) {
      return;
    }
    const subscription = agent.subscribe({
      onRunStartedEvent: () => {
        setError(null);
      },
      onRunErrorEvent: ({ event }) => {
        reportError(mapRunErrorMessage(event.message));
      },
      onRunFailed: ({ error: runError }) => {
        reportError(mapRunErrorMessage(runError.message));
      },
    });
    return () => {
      subscription.unsubscribe();
    };
  }, [agent, isReady, reportError]);

  const value = useMemo<AssistantErrorContextValue>(
    () => ({
      error,
      clear: () => {
        setError(null);
      },
    }),
    [error],
  );

  return (
    <aside
      aria-label={ASSISTANT_TITLE}
      className="flex h-screen w-[var(--assistant-w)] shrink-0 flex-col border-l border-line bg-paper"
    >
      <header className="flex h-[var(--topbar-h)] shrink-0 items-center gap-3 border-b border-line px-4">
        <h2 className="text-lg font-semibold">{ASSISTANT_TITLE}</h2>
        {headerAction !== undefined ? <div className="ml-auto">{headerAction}</div> : null}
      </header>
      <p className="shrink-0 border-b border-line px-4 py-2 text-xs text-ink-muted">
        {assistantContextLine(offer)}
      </p>
      <div className="flex min-h-0 flex-1 flex-col p-3">
        <AssistantErrorContext.Provider value={value}>
          <CopilotChat
            agentId="default"
            labels={ASSISTANT_CHAT_LABELS}
            chatView={AssistantChatView}
            onError={(event) => {
              if ("error" in event) {
                reportError(mapRunErrorMessage(event.error.message));
              }
            }}
            className="h-full"
          />
        </AssistantErrorContext.Provider>
      </div>
    </aside>
  );
}
