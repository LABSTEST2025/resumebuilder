import { createEmptyCv } from "../domain/cv/empty";
import {
  addEntry,
  moveEntry,
  removeEntry,
  setPersonalField,
  setSummary,
  updateEntry,
} from "../domain/cv/operations";
import { applyProposal } from "../domain/cv/proposals";
import type { Cv } from "../domain/cv/schema";
import type { LoadResult } from "./persistence";
import type { AppAction, AppState } from "./types";

/** Every action except hydration: hydration needs storage, so the store runs it. */
export type ReducibleAction = Exclude<AppAction, { type: "store/hydrate" }>;

export function createInitialState(): AppState {
  return {
    hydrated: false,
    cv: createEmptyCv(),
    offer: null,
    persistence: { status: "idle", corruptOnLoad: false, corruptDismissed: false },
    analysis: { status: "idle", via: null, error: null },
    decisions: {},
    lastAccepted: null,
  };
}

/**
 * Applies a validated load result once. A valid envelope is already persisted,
 * so the indicator can report "saved"; an absent or corrupt store leaves it
 * idle (first run shows no indicator, corrupt data shows the S0.corrupt banner).
 */
export function hydrate(state: AppState, load: LoadResult): AppState {
  if (state.hydrated) {
    return state;
  }

  switch (load.kind) {
    case "absent":
      return {
        ...state,
        hydrated: true,
        cv: createEmptyCv(),
        offer: null,
        persistence: { status: "idle", corruptOnLoad: false, corruptDismissed: false },
      };
    case "corrupt":
      return {
        ...state,
        hydrated: true,
        cv: createEmptyCv(),
        offer: null,
        persistence: { status: "idle", corruptOnLoad: true, corruptDismissed: false },
      };
    case "loaded":
      return {
        ...state,
        hydrated: true,
        cv: load.data.cv,
        offer: load.data.offer,
        persistence: { status: "saved", corruptOnLoad: false, corruptDismissed: false },
      };
  }
}

function withCv(state: AppState, cv: Cv): AppState {
  return cv === state.cv ? state : { ...state, cv };
}

/**
 * Pure reducer for every non-hydration action. The store performs the
 * synchronous save whenever `cv` or `offer` changed (architecture §4.3).
 */
export function reduce(state: AppState, action: ReducibleAction): AppState {
  switch (action.type) {
    case "cv/setPersonalField":
      return withCv(state, setPersonalField(state.cv, action.field, action.value));

    case "cv/setSummary":
      return withCv(state, setSummary(state.cv, action.value));

    case "cv/addEntry":
      return withCv(state, addEntry(state.cv, action.section, action.id));

    case "cv/updateEntry":
      // The domain schema validates the patch and drops unknown fields.
      return withCv(state, updateEntry(state.cv, action.section, action.id, action.patch));

    case "cv/removeEntry":
      return withCv(state, removeEntry(state.cv, action.section, action.id));

    case "cv/moveEntry":
      return withCv(state, moveEntry(state.cv, action.section, action.id, action.direction));

    case "proposal/accept": {
      const { proposalId } = action.proposal;
      // Anti double click (FR23): a decision already exists, nothing happens.
      if (state.decisions[proposalId]) {
        return state;
      }

      const result = applyProposal(state.cv, action.proposal);
      if (!result.ok) {
        // Stale or invalid target: the CV is untouched (FR23).
        return {
          ...state,
          decisions: { ...state.decisions, [proposalId]: "stale" },
        };
      }

      return {
        ...state,
        cv: result.cv,
        decisions: { ...state.decisions, [proposalId]: "accepted" },
        lastAccepted: { target: action.proposal.target, nonce: Date.now() },
      };
    }

    case "proposal/refuse": {
      // FR24: refusing never touches the CV, and the first decision sticks.
      if (state.decisions[action.proposalId]) {
        return state;
      }
      return {
        ...state,
        decisions: { ...state.decisions, [action.proposalId]: "refused" },
      };
    }

    case "offer/analysisStarted":
      return {
        ...state,
        analysis: { status: "loading", via: action.via, error: null },
      };

    case "offer/analysisFailed":
      // FR17: the previous active offer stays displayed unchanged.
      return {
        ...state,
        analysis: { status: "error", via: state.analysis.via, error: action.error },
      };

    case "offer/analysisSucceeded":
      // FR19: a successful analysis replaces the single active offer.
      return {
        ...state,
        offer: action.offer,
        analysis: { status: "idle", via: null, error: null },
      };

    case "ui/dismissCorruptBanner":
      return state.persistence.corruptDismissed
        ? state
        : {
            ...state,
            persistence: { ...state.persistence, corruptDismissed: true },
          };
  }
}
