import { describe, expect, it } from "vitest";

import cvFullJson from "../../contracts/fixtures/cv-full.json";
import expectations from "../../contracts/fixtures/expectations.json";
import offerDemo from "../../contracts/fixtures/offer-demo.json";
import { Cv } from "../domain/cv/schema";
import { ActiveOffer } from "../domain/offer/schema";
import {
  loadPersisted,
  PERSISTENCE_KEY,
  savePersisted,
  type StorageLike,
} from "./persistence";

function fullCv(): Cv {
  return Cv.parse(cvFullJson);
}

function activeOffer(): ActiveOffer {
  return ActiveOffer.parse({
    id: "00000000-0000-4000-8000-000000000001",
    source: { kind: "url", url: offerDemo.url },
    analyzedAt: "2026-11-13T09:42:00Z",
    content: offerDemo.text,
    truncated: false,
    cvWasEmpty: false,
    keyPoints: expectations.offerDemo,
  });
}

interface MemoryStorage extends StorageLike {
  readonly values: Map<string, string>;
  readonly writes: { key: string; value: string }[];
}

function memoryStorage(initial: Record<string, string> = {}): MemoryStorage {
  const values = new Map(Object.entries(initial));
  const writes: { key: string; value: string }[] = [];
  return {
    values,
    writes,
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, value);
      writes.push({ key, value });
    },
  };
}

describe("persisted envelope", () => {
  it("treats a missing storage as a first run", () => {
    expect(loadPersisted(null)).toEqual({ kind: "absent" });
  });

  it("treats a missing key as a first run", () => {
    expect(loadPersisted(memoryStorage())).toEqual({ kind: "absent" });
  });

  it("loads a valid envelope with an active offer", () => {
    const cv = fullCv();
    const offer = activeOffer();
    const storage = memoryStorage({
      [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv, offer }),
    });

    expect(loadPersisted(storage)).toEqual({ kind: "loaded", data: { cv, offer } });
  });

  it("loads a valid envelope without an offer", () => {
    const cv = fullCv();
    const storage = memoryStorage({
      [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv, offer: null }),
    });

    expect(loadPersisted(storage)).toEqual({ kind: "loaded", data: { cv, offer: null } });
  });

  it("reports invalid JSON as corrupt", () => {
    const storage = memoryStorage({ [PERSISTENCE_KEY]: "{not json" });
    expect(loadPersisted(storage)).toEqual({ kind: "corrupt" });
  });

  it("reports an unknown schema version as corrupt", () => {
    const storage = memoryStorage({
      [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 2, cv: fullCv(), offer: null }),
    });
    expect(loadPersisted(storage)).toEqual({ kind: "corrupt" });
  });

  it("rejects a persisted offer whose source URL is javascript: (finding #90)", () => {
    const offer = { ...activeOffer(), source: { kind: "url", url: "javascript:alert(1)" } };
    const storage = memoryStorage({
      [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv: fullCv(), offer }),
    });

    expect(loadPersisted(storage)).toEqual({ kind: "corrupt" });
  });

  it("reports a schema failure as corrupt", () => {
    const storage = memoryStorage({
      [PERSISTENCE_KEY]: JSON.stringify({
        schemaVersion: 1,
        cv: { personal: { fullName: "" } },
        offer: null,
      }),
    });
    expect(loadPersisted(storage)).toEqual({ kind: "corrupt" });
  });

  it("treats a throwing storage as absent", () => {
    const storage: StorageLike = {
      getItem() {
        throw new DOMException("Access denied", "SecurityError");
      },
      setItem() {},
    };
    expect(loadPersisted(storage)).toEqual({ kind: "absent" });
  });

  it("writes {schemaVersion, cv, offer} under atelier-cv/v1", () => {
    const storage = memoryStorage();
    const cv = fullCv();
    const offer = activeOffer();

    savePersisted(storage, { cv, offer });

    expect(storage.writes).toHaveLength(1);
    expect(storage.writes[0]?.key).toBe(PERSISTENCE_KEY);
    const raw = storage.values.get(PERSISTENCE_KEY);
    expect(raw).toBeDefined();
    const envelope = JSON.parse(raw ?? "") as Record<string, unknown>;
    expect(Object.keys(envelope)).toEqual(["schemaVersion", "cv", "offer"]);
    expect(envelope).toEqual({ schemaVersion: 1, cv, offer });
  });

  it("rewrites the key on a later save", () => {
    const storage = memoryStorage({ [PERSISTENCE_KEY]: "garbage" });
    const cv = fullCv();

    savePersisted(storage, { cv, offer: null });

    expect(loadPersisted(storage)).toEqual({ kind: "loaded", data: { cv, offer: null } });
  });

  it("fails loudly without storage", () => {
    expect(() => savePersisted(null, { cv: fullCv(), offer: null })).toThrow(/storage/i);
  });

  it("propagates a storage write failure", () => {
    const storage: StorageLike = {
      getItem() {
        return null;
      },
      setItem() {
        throw new Error("QuotaExceededError");
      },
    };
    expect(() => savePersisted(storage, { cv: fullCv(), offer: null })).toThrow(
      /QuotaExceededError/,
    );
  });
});
