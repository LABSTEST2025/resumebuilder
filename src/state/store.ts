import { hydrate, reduce, createInitialState } from "./reducer";
import { loadPersisted, savePersisted, type StorageLike } from "./persistence";
import type { AppAction, AppState, AppStore } from "./types";

/**
 * Creates the client store. Dispatch is synchronous and every action that
 * changes `cv` or `offer` writes the envelope before listeners are notified
 * (FR12, FR19, NFR1).
 */
export function createAppStore(storage: StorageLike | null): AppStore {
  let state = createInitialState();
  const listeners = new Set<() => void>();

  function setState(next: AppState): void {
    if (next === state) {
      return;
    }
    state = next;
    for (const listener of [...listeners]) {
      listener();
    }
  }

  return {
    getState() {
      return state;
    },

    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    dispatch(action: AppAction) {
      if (action.type === "store/hydrate") {
        setState(hydrate(state, loadPersisted(storage)));
        return;
      }

      const next = reduce(state, action);
      if (next === state) {
        return;
      }

      let finalState = next;
      if (next.cv !== state.cv || next.offer !== state.offer) {
        try {
          savePersisted(storage, { cv: next.cv, offer: next.offer });
          finalState = {
            ...next,
            persistence: { ...next.persistence, status: "saved" },
          };
        } catch {
          // Quota exceeded, denied storage or no storage: keep the in-memory
          // state and surface S0.save-error (architecture §4.3).
          finalState = {
            ...next,
            persistence: { ...next.persistence, status: "error" },
          };
        }
      }

      setState(finalState);
    },
  };
}
