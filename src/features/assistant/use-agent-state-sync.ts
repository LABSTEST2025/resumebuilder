"use client";

import { useAgent } from "@copilotkit/react-core/v2";
import { useEffect, useRef } from "react";

import type { Cv } from "../../domain/cv/schema";
import type { ActiveOffer } from "../../domain/offer/schema";
import { useAppState } from "../../state/hooks";

/** The only state the assistant receives (architecture §4.1, §4.8). */
export interface AgentStateSnapshot {
  cv: Cv;
  offer: ActiveOffer | null;
}

/**
 * Pushes the client store to the agent state in one direction only: the
 * browser is the source of truth, and the assistant never writes back.
 *
 * `setState` is called (1) once hydration has read localStorage, (2) on every
 * CV/offer change and (3) after a run completes or fails: the runtime's final
 * state snapshot may predate an edit made during the run, so it is rewritten
 * with the current store value (FR12, FR20, FR25).
 */
export function useAgentStateSync(): void {
  const { agent, isReady } = useAgent();
  const hydrated = useAppState((state) => state.hydrated);
  const cv = useAppState((state) => state.cv);
  const offer = useAppState((state) => state.offer);

  // The subscriber is installed once per agent; it must read the latest state
  // without re-subscribing on every keystroke.
  const latestState = useRef<AgentStateSnapshot>({ cv, offer });

  useEffect(() => {
    latestState.current = { cv, offer };
  }, [cv, offer]);

  useEffect(() => {
    if (!hydrated || !isReady) {
      return;
    }
    agent.setState(latestState.current);

    const subscription = agent.subscribe({
      onRunFinalized: () => {
        agent.setState(latestState.current);
      },
      onRunFailed: () => {
        agent.setState(latestState.current);
      },
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [agent, isReady, hydrated]);

  useEffect(() => {
    if (!hydrated || !isReady) {
      return;
    }
    agent.setState({ cv, offer });
  }, [agent, isReady, hydrated, cv, offer]);
}
