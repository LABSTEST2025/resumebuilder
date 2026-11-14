import { describe, expect, it, vi } from "vitest";

import cvFullJson from "../../contracts/fixtures/cv-full.json";
import expectations from "../../contracts/fixtures/expectations.json";
import offerDemo from "../../contracts/fixtures/offer-demo.json";
import { createEmptyCv } from "../domain/cv/empty";
import { Cv } from "../domain/cv/schema";
import { ActiveOffer } from "../domain/offer/schema";
import { loadPersisted, PERSISTENCE_KEY, type StorageLike } from "./persistence";
import { createAppStore } from "./store";
import type { AppStore } from "./types";

function fullCv(): Cv {
  return Cv.parse(cvFullJson);
}

function activeOffer(id = "00000000-0000-4000-8000-000000000001"): ActiveOffer {
  return ActiveOffer.parse({
    id,
    source: { kind: "url", url: offerDemo.url },
    analyzedAt: "2026-11-13T09:42:00Z",
    content: offerDemo.text,
    truncated: false,
    cvWasEmpty: false,
    keyPoints: expectations.offerDemo,
  });
}

interface FakeStorage extends StorageLike {
  readonly values: Map<string, string>;
  readonly writes: { key: string; value: string }[];
  failWrites: boolean;
  failReads: boolean;
}

function fakeStorage(initial: Record<string, string> = {}): FakeStorage {
  const values = new Map(Object.entries(initial));
  const writes: { key: string; value: string }[] = [];
  const storage: FakeStorage = {
    values,
    writes,
    failWrites: false,
    failReads: false,
    getItem(key) {
      if (storage.failReads) {
        throw new Error("read denied");
      }
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      if (storage.failWrites) {
        throw new Error("QuotaExceededError");
      }
      values.set(key, value);
      writes.push({ key, value });
    },
  };
  return storage;
}

function seededStorage(cv: Cv = fullCv(), offer: ActiveOffer | null = null): FakeStorage {
  return fakeStorage({
    [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv, offer }),
  });
}

function hydratedStore(storage: StorageLike | null): AppStore {
  const store = createAppStore(storage);
  store.dispatch({ type: "store/hydrate" });
  return store;
}

function storedEnvelope(storage: FakeStorage): {
  schemaVersion: unknown;
  cv: Cv;
  offer: ActiveOffer | null;
} {
  const raw = storage.values.get(PERSISTENCE_KEY);
  if (raw === undefined) {
    throw new Error("nothing stored");
  }
  const parsed: unknown = JSON.parse(raw);
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error("the stored envelope is not an object");
  }
  const record = parsed as Record<string, unknown>;
  return {
    schemaVersion: record["schemaVersion"],
    cv: Cv.parse(record["cv"]),
    offer: record["offer"] === null ? null : ActiveOffer.parse(record["offer"]),
  };
}

describe("createAppStore — hydration", () => {
  it("restores the CV and the active offer", () => {
    const cv = fullCv();
    const offer = activeOffer();
    const store = hydratedStore(seededStorage(cv, offer));

    expect(store.getState().hydrated).toBe(true);
    expect(store.getState().cv).toEqual(cv);
    expect(store.getState().offer).toEqual(offer);
  });

  it("starts with an empty CV when nothing is stored", () => {
    const store = hydratedStore(fakeStorage());
    expect(store.getState().hydrated).toBe(true);
    expect(store.getState().cv).toEqual(createEmptyCv());
    expect(store.getState().offer).toBeNull();
    expect(store.getState().persistence.corruptOnLoad).toBe(false);
  });

  it("starts with an empty CV and no offer when the storage is absent", () => {
    const store = hydratedStore(null);
    expect(store.getState().hydrated).toBe(true);
    expect(store.getState().offer).toBeNull();
    expect(store.getState().persistence.corruptOnLoad).toBe(false);
  });

  it("flags corrupt data and keeps an empty CV and no offer", () => {
    const storage = fakeStorage({ [PERSISTENCE_KEY]: "{oops" });
    const store = hydratedStore(storage);

    expect(store.getState().cv.personal.fullName).toBe("");
    expect(store.getState().cv.experiences).toEqual([]);
    expect(store.getState().offer).toBeNull();
    expect(store.getState().persistence.corruptOnLoad).toBe(true);
  });

  it("does not overwrite an edit when hydrate runs again", () => {
    const store = hydratedStore(fakeStorage());
    store.dispatch({ type: "cv/setSummary", value: "Mon résumé" });
    store.dispatch({ type: "store/hydrate" });
    expect(store.getState().cv.summary).toBe("Mon résumé");
  });
});

describe("createAppStore — persistence", () => {
  it("saves synchronously after a CV change", () => {
    const storage = fakeStorage();
    const store = hydratedStore(storage);

    store.dispatch({ type: "cv/setSummary", value: "Profil ciblé" });

    // No await: the write must already be visible.
    expect(storage.writes).toHaveLength(1);
    expect(storedEnvelope(storage)).toMatchObject({
      schemaVersion: 1,
      cv: { summary: "Profil ciblé" },
      offer: null,
    });
    expect(store.getState().persistence.status).toBe("saved");
  });

  it("saves after every CV-changing action", () => {
    const storage = fakeStorage();
    const store = hydratedStore(storage);
    const firstId = "entry-1";
    const secondId = "entry-2";

    store.dispatch({ type: "cv/setPersonalField", field: "title", value: "Lead" });
    store.dispatch({ type: "cv/setSummary", value: "Profil" });
    store.dispatch({ type: "cv/addEntry", section: "experiences", id: firstId });
    store.dispatch({ type: "cv/addEntry", section: "experiences", id: secondId });
    store.dispatch({
      type: "cv/updateEntry",
      section: "experiences",
      id: firstId,
      patch: { position: "Développeuse" },
    });
    store.dispatch({ type: "cv/moveEntry", section: "experiences", id: secondId, direction: "up" });
    store.dispatch({ type: "cv/removeEntry", section: "experiences", id: secondId });
    store.dispatch({
      type: "proposal/accept",
      proposal: {
        proposalId: "proposal-1",
        target: "summary",
        before: "Profil",
        after: "Profil accepté",
      },
    });

    expect(storage.writes).toHaveLength(8);
    expect(storedEnvelope(storage).cv.summary).toBe("Profil accepté");
  });

  it("saves the active offer after a successful analysis", () => {
    const storage = fakeStorage();
    const store = hydratedStore(storage);
    const offer = activeOffer();

    store.dispatch({ type: "offer/analysisSucceeded", offer });

    expect(storage.writes).toHaveLength(1);
    expect(storedEnvelope(storage).offer).toEqual(offer);
  });

  it("does not save when nothing persistent changed", () => {
    const storage = seededStorage(fullCv(), activeOffer());
    const store = hydratedStore(storage);
    const writesAfterHydration = storage.writes.length;

    store.dispatch({ type: "offer/analysisStarted", via: "url" });
    store.dispatch({ type: "offer/analysisFailed", error: "fetch_timeout" });
    store.dispatch({ type: "proposal/refuse", proposalId: "proposal-1" });
    store.dispatch({ type: "ui/dismissCorruptBanner" });
    store.dispatch({
      type: "proposal/accept",
      proposal: {
        proposalId: "proposal-2",
        target: "summary",
        before: "Ce n'est plus le résumé courant",
        after: "x",
      },
    });

    expect(storage.writes).toHaveLength(writesAfterHydration);
  });

  it("writes only once for a double accept", () => {
    const storage = seededStorage();
    const store = hydratedStore(storage);
    const cv = store.getState().cv;
    const proposal = {
      proposalId: "proposal-1",
      target: "summary",
      before: cv.summary,
      after: "Premier",
    };

    store.dispatch({ type: "proposal/accept", proposal });
    store.dispatch({
      type: "proposal/accept",
      proposal: { ...proposal, after: "Deuxième" },
    });

    expect(storage.writes).toHaveLength(1);
    expect(store.getState().cv.summary).toBe("Premier");
  });

  it("never persists transient decisions or analysis", () => {
    const storage = seededStorage();
    const store = hydratedStore(storage);
    const cv = store.getState().cv;

    store.dispatch({
      type: "proposal/accept",
      proposal: {
        proposalId: "proposal-1",
        target: "summary",
        before: cv.summary,
        after: "Accepté",
      },
    });

    const raw = storage.values.get(PERSISTENCE_KEY);
    expect(raw).toBeDefined();
    const envelope = JSON.parse(raw ?? "") as Record<string, unknown>;
    expect(Object.keys(envelope)).toEqual(["schemaVersion", "cv", "offer"]);
    expect(envelope).not.toHaveProperty("decisions");
    expect(envelope).not.toHaveProperty("lastAccepted");
    expect(envelope).not.toHaveProperty("analysis");
    expect(store.getState().decisions["proposal-1"]).toBe("accepted");
  });

  it("rewrites a corrupt key at the first save", () => {
    const storage = fakeStorage({ [PERSISTENCE_KEY]: "{oops" });
    const store = hydratedStore(storage);
    expect(store.getState().persistence.corruptOnLoad).toBe(true);

    store.dispatch({ type: "cv/setSummary", value: "Reparti de zéro" });

    const loaded = loadPersisted(storage);
    expect(loaded.kind).toBe("loaded");
    if (loaded.kind === "loaded") {
      expect(loaded.data.cv.summary).toBe("Reparti de zéro");
      expect(loaded.data.offer).toBeNull();
    }
    expect(store.getState().persistence.corruptOnLoad).toBe(true);
  });
});

describe("createAppStore — storage failures", () => {
  it("keeps the in-memory state and flags an error when the quota is exceeded", () => {
    const storage = fakeStorage();
    const store = hydratedStore(storage);
    storage.failWrites = true;

    store.dispatch({ type: "cv/setSummary", value: "Toujours en mémoire" });

    expect(store.getState().cv.summary).toBe("Toujours en mémoire");
    expect(store.getState().persistence.status).toBe("error");
    expect(storage.values.has(PERSISTENCE_KEY)).toBe(false);
  });

  it("clears the error on the next successful save", () => {
    const storage = fakeStorage();
    const store = hydratedStore(storage);
    storage.failWrites = true;
    store.dispatch({ type: "cv/setSummary", value: "Premier" });

    storage.failWrites = false;
    store.dispatch({ type: "cv/setSummary", value: "Deuxième" });

    expect(store.getState().persistence.status).toBe("saved");
    expect(storedEnvelope(storage).cv.summary).toBe("Deuxième");
  });

  it("flags an error when no storage is available", () => {
    const store = hydratedStore(null);

    store.dispatch({ type: "cv/setSummary", value: "En mémoire seulement" });

    expect(store.getState().cv.summary).toBe("En mémoire seulement");
    expect(store.getState().persistence.status).toBe("error");
  });

  it("treats a throwing read as absent and still starts empty", () => {
    const storage = fakeStorage();
    storage.failReads = true;
    const store = hydratedStore(storage);

    expect(store.getState().hydrated).toBe(true);
    expect(store.getState().cv.personal.fullName).toBe("");
    expect(store.getState().persistence.corruptOnLoad).toBe(false);
  });
});

describe("createAppStore — subscription", () => {
  it("notifies subscribers on changes and stops after unsubscribe", () => {
    const store = hydratedStore(fakeStorage());
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);

    store.dispatch({ type: "cv/setSummary", value: "A" });
    expect(listener).toHaveBeenCalledTimes(1);

    unsubscribe();
    store.dispatch({ type: "cv/setSummary", value: "B" });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not notify for a no-op action", () => {
    const store = hydratedStore(fakeStorage());
    const listener = vi.fn();
    store.subscribe(listener);

    store.dispatch({ type: "cv/removeEntry", section: "experiences", id: "missing" });

    expect(listener).not.toHaveBeenCalled();
  });
});
