import { act, cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import cvFullJson from "../../../contracts/fixtures/cv-full.json";
import expectations from "../../../contracts/fixtures/expectations.json";
import offerDemo from "../../../contracts/fixtures/offer-demo.json";
import { Cv } from "../../domain/cv/schema";
import { ActiveOffer } from "../../domain/offer/schema";
import { AppStoreProvider } from "../../state/hooks";
import { PERSISTENCE_KEY, type StorageLike } from "../../state/persistence";
import { createAppStore } from "../../state/store";
import type { AppStore } from "../../state/types";
import { useAgentStateSync } from "./use-agent-state-sync";

const mocks = vi.hoisted(() => ({
  useAgent: vi.fn(),
}));

vi.mock("@copilotkit/react-core/v2", () => ({
  useAgent: mocks.useAgent,
}));

interface RunSubscriber {
  onRunFinalized?: () => void;
  onRunFailed?: () => void;
}

interface FakeAgent {
  setState: ReturnType<typeof vi.fn>;
  subscribe: ReturnType<typeof vi.fn>;
  readonly state: never;
}

function fakeAgent(): { agent: FakeAgent; subscribers: RunSubscriber[] } {
  const subscribers: RunSubscriber[] = [];
  const agent: FakeAgent = {
    setState: vi.fn(),
    subscribe: vi.fn((subscriber: RunSubscriber) => {
      subscribers.push(subscriber);
      return { unsubscribe: vi.fn() };
    }),
    get state(): never {
      throw new Error("the assistant must never read the CV from agent.state");
    },
  };
  return { agent, subscribers };
}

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

function offer(): ActiveOffer {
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

function seededStore(cv: Cv, activeOffer: ActiveOffer | null): AppStore {
  const storage = memoryStorage({
    [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv, offer: activeOffer }),
  });
  return createAppStore(storage);
}

function SyncProbe() {
  useAgentStateSync();
  return null;
}

beforeEach(() => {
  mocks.useAgent.mockReset();
});

afterEach(() => {
  cleanup();
});

describe("useAgentStateSync", () => {
  it("pushes the hydrated CV and offer to the agent", async () => {
    const { agent, subscribers } = fakeAgent();
    mocks.useAgent.mockReturnValue({ agent, isReady: true });
    const cv = Cv.parse(cvFullJson);
    const activeOffer = offer();
    const store = seededStore(cv, activeOffer);

    render(
      <AppStoreProvider store={store}>
        <SyncProbe />
      </AppStoreProvider>,
    );

    await waitFor(() => {
      expect(agent.setState).toHaveBeenCalledWith({ cv, offer: activeOffer });
    });
    expect(subscribers.length).toBeGreaterThan(0);
  });

  it("does not push anything before hydration", () => {
    const { agent } = fakeAgent();
    mocks.useAgent.mockReturnValue({ agent, isReady: true });
    const store = seededStore(Cv.parse(cvFullJson), null);

    render(
      <AppStoreProvider store={store}>
        <SyncProbe />
      </AppStoreProvider>,
    );

    // The provider hydrates in an effect; the first render must not send the
    // empty initial CV to the agent.
    const callsBeforeHydration = agent.setState.mock.calls;
    for (const [state] of callsBeforeHydration) {
      expect((state as { cv: Cv }).cv.personal.fullName).not.toBe("");
    }
  });

  it("pushes every CV or offer change", async () => {
    const { agent } = fakeAgent();
    mocks.useAgent.mockReturnValue({ agent, isReady: true });
    const cv = Cv.parse(cvFullJson);
    const store = seededStore(cv, null);

    render(
      <AppStoreProvider store={store}>
        <SyncProbe />
      </AppStoreProvider>,
    );
    await waitFor(() => {
      expect(agent.setState).toHaveBeenCalledWith({ cv, offer: null });
    });

    act(() => {
      store.dispatch({ type: "cv/setSummary", value: "Nouveau résumé" });
    });
    await waitFor(() => {
      expect(agent.setState).toHaveBeenLastCalledWith({
        cv: store.getState().cv,
        offer: null,
      });
    });

    const acceptedOffer = offer();
    act(() => {
      store.dispatch({ type: "offer/analysisSucceeded", offer: acceptedOffer });
    });
    await waitFor(() => {
      expect(agent.setState).toHaveBeenLastCalledWith({
        cv: store.getState().cv,
        offer: acceptedOffer,
      });
    });
  });

  it("rewrites the state when a run finalizes or fails", async () => {
    const { agent, subscribers } = fakeAgent();
    mocks.useAgent.mockReturnValue({ agent, isReady: true });
    const cv = Cv.parse(cvFullJson);
    const store = seededStore(cv, null);

    render(
      <AppStoreProvider store={store}>
        <SyncProbe />
      </AppStoreProvider>,
    );
    await waitFor(() => {
      expect(subscribers.length).toBeGreaterThan(0);
    });

    act(() => {
      store.dispatch({ type: "cv/setSummary", value: "Édité pendant le run" });
    });
    const latest = store.getState().cv;
    agent.setState.mockClear();

    const subscriber = subscribers[subscribers.length - 1];
    if (subscriber === undefined) {
      throw new Error("the sync hook must subscribe to run lifecycle events");
    }
    subscriber.onRunFinalized?.();
    expect(agent.setState).toHaveBeenLastCalledWith({ cv: latest, offer: null });

    agent.setState.mockClear();
    subscriber.onRunFailed?.();
    expect(agent.setState).toHaveBeenLastCalledWith({ cv: latest, offer: null });
  });
});
