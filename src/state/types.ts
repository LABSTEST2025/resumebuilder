import type { ProposalPayload } from "../domain/cv/proposals";
import type { Cv, RepeatableSection } from "../domain/cv/schema";
import type { ActiveOffer, OfferErrorCode } from "../domain/offer/schema";

/** Outcome of a proposal card, kept in memory only (never persisted). */
export type Decision = "applying" | "accepted" | "refused" | "stale";

export interface PersistenceState {
  status: "idle" | "saved" | "error";
  /** True when the stored envelope was unreadable at load time (NFR13). */
  corruptOnLoad: boolean;
  corruptDismissed: boolean;
}

export interface AnalysisState {
  status: "idle" | "loading" | "error";
  via: "url" | "text" | null;
  error: OfferErrorCode | null;
}

export interface LastAccepted {
  target: string;
  nonce: number;
}

export interface AppState {
  /** False until the persisted envelope has been read (no empty-CV flash). */
  hydrated: boolean;
  /** Persisted. */
  cv: Cv;
  /** Persisted; at most one active offer. */
  offer: ActiveOffer | null;
  persistence: PersistenceState;
  analysis: AnalysisState;
  /** Not persisted. */
  decisions: Record<string, Decision>;
  /** Drives the 2 s highlight after an accepted proposal. */
  lastAccepted: LastAccepted | null;
}

/**
 * Every mutation goes through this union. There is deliberately no action that
 * replaces the whole CV: only manual field/entry edits and `proposal/accept`
 * can change it (FR25).
 */
export type AppAction =
  | { type: "store/hydrate" }
  | {
      type: "cv/setPersonalField";
      field: "fullName" | "title" | "email" | "phone" | "city";
      value: string;
    }
  | { type: "cv/setSummary"; value: string }
  | { type: "cv/addEntry"; section: RepeatableSection; id: string }
  | {
      type: "cv/updateEntry";
      section: RepeatableSection;
      id: string;
      patch: Record<string, unknown>;
    }
  | { type: "cv/removeEntry"; section: RepeatableSection; id: string }
  | {
      type: "cv/moveEntry";
      section: RepeatableSection;
      id: string;
      direction: "up" | "down";
    }
  | { type: "proposal/accept"; proposal: ProposalPayload }
  | { type: "proposal/refuse"; proposalId: string }
  | { type: "offer/analysisStarted"; via: "url" | "text" }
  | { type: "offer/analysisFailed"; error: OfferErrorCode }
  | { type: "offer/analysisSucceeded"; offer: ActiveOffer }
  | { type: "ui/dismissCorruptBanner" };

export interface AppStore {
  getState(): AppState;
  subscribe(listener: () => void): () => void;
  dispatch(action: AppAction): void;
}
