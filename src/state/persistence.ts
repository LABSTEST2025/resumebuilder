import { z } from "zod";

import { Cv } from "../domain/cv/schema";
import { ActiveOffer } from "../domain/offer/schema";
import { SCHEMA_VERSION } from "../domain/schema-version";

/** Single localStorage key of the persisted envelope (architecture §4.1). */
export const PERSISTENCE_KEY = "atelier-cv/v1";

/** The two pieces of data that survive a reload (FR12, FR19). */
export interface PersistedData {
  cv: Cv;
  offer: ActiveOffer | null;
}

/** Minimal storage surface the store needs; `null` means "no storage here". */
export type StorageLike = Pick<Storage, "getItem" | "setItem">;

/**
 * Shallow envelope shape. `cv` and `offer` are validated separately with their
 * own schemas: nesting both large schemas in one object makes TypeScript's
 * inference blow up, and the two-step validation gives the same guarantee.
 */
const EnvelopeShape = z.object({
  schemaVersion: z.literal(SCHEMA_VERSION),
  cv: z.unknown(),
  offer: z.unknown(),
});

function parseEnvelope(raw: unknown): PersistedData | null {
  const envelope = EnvelopeShape.safeParse(raw);
  if (!envelope.success) {
    return null;
  }

  const cv = Cv.safeParse(envelope.data.cv);
  if (!cv.success) {
    return null;
  }

  if (envelope.data.offer === null) {
    return { cv: cv.data, offer: null };
  }

  const offer = ActiveOffer.safeParse(envelope.data.offer);
  if (!offer.success) {
    return null;
  }

  return { cv: cv.data, offer: offer.data };
}

export type LoadResult =
  | { kind: "absent" }
  | { kind: "loaded"; data: PersistedData }
  | { kind: "corrupt" };

/**
 * Reads and validates the persisted envelope. Absent storage or key means
 * "first run" (empty CV, no banner). Invalid JSON, a different schema version
 * or a Zod failure means "corrupt" (empty CV, null offer, S0.corrupt banner).
 * A throwing read (denied storage, SecurityError) is treated as absent: the
 * storage is unavailable, not the data unreadable, so no corrupt banner is
 * shown. The first edit still surfaces S0.save-error if writing also fails.
 */
export function loadPersisted(storage: StorageLike | null): LoadResult {
  if (storage === null) {
    return { kind: "absent" };
  }

  let raw: string | null;
  try {
    raw = storage.getItem(PERSISTENCE_KEY);
  } catch {
    return { kind: "absent" };
  }

  if (raw === null) {
    return { kind: "absent" };
  }

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { kind: "corrupt" };
  }

  const data = parseEnvelope(json);
  return data === null ? { kind: "corrupt" } : { kind: "loaded", data };
}

/**
 * Writes the envelope synchronously (FR12). Any storage failure (quota, denied
 * storage, no storage at all) is rethrown so the store can flag `error` while
 * keeping the in-memory state.
 */
export function savePersisted(storage: StorageLike | null, data: PersistedData): void {
  if (storage === null) {
    throw new Error("No storage is available");
  }

  const envelope = {
    schemaVersion: SCHEMA_VERSION,
    cv: data.cv,
    offer: data.offer,
  };
  storage.setItem(PERSISTENCE_KEY, JSON.stringify(envelope));
}
