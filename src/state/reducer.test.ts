import { describe, expect, it } from "vitest";

import cvFullJson from "../../contracts/fixtures/cv-full.json";
import expectations from "../../contracts/fixtures/expectations.json";
import offerDemo from "../../contracts/fixtures/offer-demo.json";
import { createEmptyCv } from "../domain/cv/empty";
import { Cv } from "../domain/cv/schema";
import { ActiveOffer } from "../domain/offer/schema";
import { createInitialState, hydrate, reduce } from "./reducer";
import type { AppState } from "./types";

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

function loadedState(cv: Cv = fullCv(), offer: ActiveOffer | null = null): AppState {
  return hydrate(createInitialState(), { kind: "loaded", data: { cv, offer } });
}

describe("initial state and hydration", () => {
  it("starts empty and not hydrated", () => {
    const state = createInitialState();
    expect(state.hydrated).toBe(false);
    expect(state.cv).toEqual(createEmptyCv());
    expect(state.offer).toBeNull();
    expect(state.persistence).toEqual({
      status: "idle",
      corruptOnLoad: false,
      corruptDismissed: false,
    });
    expect(state.analysis).toEqual({ status: "idle", via: null, error: null });
    expect(state.decisions).toEqual({});
    expect(state.lastAccepted).toBeNull();
  });

  it("hydrates an absent store to an empty CV without a banner", () => {
    const state = hydrate(createInitialState(), { kind: "absent" });
    expect(state.hydrated).toBe(true);
    expect(state.cv).toEqual(createEmptyCv());
    expect(state.offer).toBeNull();
    expect(state.persistence.corruptOnLoad).toBe(false);
  });

  it("hydrates a corrupt store to an empty CV, no offer and the corrupt banner", () => {
    const state = hydrate(createInitialState(), { kind: "corrupt" });
    expect(state.hydrated).toBe(true);
    expect(state.cv).toEqual(createEmptyCv());
    expect(state.offer).toBeNull();
    expect(state.persistence.corruptOnLoad).toBe(true);
    expect(state.persistence.corruptDismissed).toBe(false);
  });

  it("restores the CV and the active offer from a valid envelope", () => {
    const cv = fullCv();
    const offer = activeOffer();
    const state = hydrate(createInitialState(), { kind: "loaded", data: { cv, offer } });
    expect(state.hydrated).toBe(true);
    expect(state.cv).toEqual(cv);
    expect(state.offer).toEqual(offer);
    expect(state.persistence.status).toBe("saved");
  });

  it("does not hydrate twice", () => {
    const state = reduce(loadedState(), { type: "cv/setSummary", value: "Modifié" });
    expect(hydrate(state, { kind: "corrupt" })).toBe(state);
  });
});

describe("CV actions", () => {
  it("updates one personal field", () => {
    const state = reduce(loadedState(), {
      type: "cv/setPersonalField",
      field: "title",
      value: "Lead développeuse",
    });
    expect(state.cv.personal.title).toBe("Lead développeuse");
    expect(state.cv.personal.fullName).toBe(fullCv().personal.fullName);
  });

  it("updates the summary", () => {
    const state = reduce(loadedState(), { type: "cv/setSummary", value: "Nouveau profil" });
    expect(state.cv.summary).toBe("Nouveau profil");
  });

  it("adds a blank entry at the end of a repeatable section", () => {
    const state = reduce(createInitialState(), {
      type: "cv/addEntry",
      section: "experiences",
      id: "entry-1",
    });
    expect(state.cv.experiences).toHaveLength(1);
    expect(state.cv.experiences[0]).toMatchObject({ id: "entry-1", position: "" });
  });

  it("ignores unknown fields and the id in cv/updateEntry", () => {
    const base = loadedState();
    const id = base.cv.experiences[0]!.id;

    const state = reduce(base, {
      type: "cv/updateEntry",
      section: "experiences",
      id,
      patch: { position: "Lead full-stack", unknownField: "ignored", id: "hijacked" },
    });

    expect(state.cv.experiences[0]!.position).toBe("Lead full-stack");
    expect(state.cv.experiences[0]!.id).toBe(id);
    expect(state.cv.experiences[0]).not.toHaveProperty("unknownField");
  });

  it("keeps the CV unchanged for an invalid update patch", () => {
    const base = loadedState();
    const id = base.cv.experiences[0]!.id;
    const state = reduce(base, {
      type: "cv/updateEntry",
      section: "experiences",
      id,
      patch: { position: 42 },
    });
    expect(state).toBe(base);
  });

  it("removes an entry", () => {
    const base = loadedState();
    const id = base.cv.experiences[0]!.id;
    const state = reduce(base, { type: "cv/removeEntry", section: "experiences", id });
    expect(state.cv.experiences.map((entry) => entry.id)).not.toContain(id);
  });

  it("moves an entry up and down", () => {
    const base = loadedState();
    const [first, second] = base.cv.experiences;
    expect(first).toBeDefined();
    expect(second).toBeDefined();

    const movedUp = reduce(base, {
      type: "cv/moveEntry",
      section: "experiences",
      id: second!.id,
      direction: "up",
    });
    expect(movedUp.cv.experiences[0]!.id).toBe(second!.id);

    const movedBack = reduce(movedUp, {
      type: "cv/moveEntry",
      section: "experiences",
      id: second!.id,
      direction: "down",
    });
    expect(movedBack.cv.experiences[0]!.id).toBe(first!.id);
  });

  it("does nothing when moving past an edge", () => {
    const base = loadedState();
    const first = base.cv.experiences[0]!;
    const state = reduce(base, {
      type: "cv/moveEntry",
      section: "experiences",
      id: first.id,
      direction: "up",
    });
    expect(state).toBe(base);
  });
});

describe("proposal decisions", () => {
  it("applies a matching proposal and records the accepted decision", () => {
    const base = loadedState();
    const proposal = {
      proposalId: "proposal-1",
      target: "summary",
      before: base.cv.summary,
      after: "Profil ciblé.",
    };

    const state = reduce(base, { type: "proposal/accept", proposal });

    expect(state.cv.summary).toBe("Profil ciblé.");
    expect(state.decisions["proposal-1"]).toBe("accepted");
    expect(state.lastAccepted?.target).toBe("summary");
    expect(typeof state.lastAccepted?.nonce).toBe("number");
  });

  it("applies an accept only once, even with a different after text", () => {
    const base = loadedState();
    const proposal = {
      proposalId: "proposal-1",
      target: "summary",
      before: base.cv.summary,
      after: "Premier texte.",
    };

    const accepted = reduce(base, { type: "proposal/accept", proposal });
    const again = reduce(accepted, {
      type: "proposal/accept",
      proposal: { ...proposal, after: "Deuxième texte." },
    });

    expect(again).toBe(accepted);
    expect(again.cv.summary).toBe("Premier texte.");
    expect(again.decisions["proposal-1"]).toBe("accepted");
  });

  it("marks a stale proposal as stale and keeps the CV unchanged", () => {
    const base = loadedState();
    const state = reduce(base, {
      type: "proposal/accept",
      proposal: {
        proposalId: "proposal-1",
        target: "summary",
        before: "Un texte qui n'est plus là",
        after: "Nouveau",
      },
    });

    expect(state.cv).toBe(base.cv);
    expect(state.decisions["proposal-1"]).toBe("stale");
    expect(state.lastAccepted).toBeNull();
  });

  it("marks an invalid target as stale and keeps the CV unchanged", () => {
    const base = loadedState();
    const state = reduce(base, {
      type: "proposal/accept",
      proposal: {
        proposalId: "proposal-1",
        target: "email",
        before: base.cv.personal.email,
        after: "x",
      },
    });

    expect(state.cv).toBe(base.cv);
    expect(state.decisions["proposal-1"]).toBe("stale");
  });

  it("never touches the CV when refusing", () => {
    const base = loadedState();
    const state = reduce(base, { type: "proposal/refuse", proposalId: "proposal-1" });

    expect(state.cv).toBe(base.cv);
    expect(state.decisions["proposal-1"]).toBe("refused");
    expect(state.lastAccepted).toBeNull();
  });

  it("keeps the first decision", () => {
    const refused = reduce(loadedState(), {
      type: "proposal/refuse",
      proposalId: "proposal-1",
    });
    const base = loadedState();
    const proposal = {
      proposalId: "proposal-1",
      target: "summary",
      before: base.cv.summary,
      after: "Nouveau",
    };

    expect(reduce(refused, { type: "proposal/accept", proposal })).toBe(refused);
    expect(reduce(refused, { type: "proposal/refuse", proposalId: "proposal-1" })).toBe(refused);
  });
});

describe("offer analysis", () => {
  it("tracks a running analysis", () => {
    const state = reduce(loadedState(), { type: "offer/analysisStarted", via: "url" });
    expect(state.analysis).toEqual({ status: "loading", via: "url", error: null });
  });

  it("keeps the active offer when the analysis fails", () => {
    const offer = activeOffer();
    const started = reduce(loadedState(fullCv(), offer), {
      type: "offer/analysisStarted",
      via: "url",
    });
    const state = reduce(started, { type: "offer/analysisFailed", error: "fetch_timeout" });

    expect(state.offer).toBe(offer);
    expect(state.analysis).toEqual({ status: "error", via: "url", error: "fetch_timeout" });
  });

  it("replaces the active offer when the analysis succeeds", () => {
    const previous = activeOffer("previous");
    const next = activeOffer("next");
    const started = reduce(loadedState(fullCv(), previous), {
      type: "offer/analysisStarted",
      via: "text",
    });
    const state = reduce(started, { type: "offer/analysisSucceeded", offer: next });

    expect(state.offer).toEqual(next);
    expect(state.analysis).toEqual({ status: "idle", via: null, error: null });
  });
});

describe("corrupt banner", () => {
  it("dismisses the banner once", () => {
    const corrupt = hydrate(createInitialState(), { kind: "corrupt" });
    const dismissed = reduce(corrupt, { type: "ui/dismissCorruptBanner" });
    expect(dismissed.persistence.corruptDismissed).toBe(true);
    expect(dismissed.persistence.corruptOnLoad).toBe(true);
    expect(reduce(dismissed, { type: "ui/dismissCorruptBanner" })).toBe(dismissed);
  });
});
