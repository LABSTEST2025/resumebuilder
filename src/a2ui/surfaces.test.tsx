import "@testing-library/jest-dom/vitest";
import { A2UIProvider, A2UIRenderer, useA2UIActions } from "@copilotkit/a2ui-renderer";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { useEffect, type ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";

import matchSchema from "../../agent/resume_agent/chat/a2ui_schemas/match.json";
import proposalSchema from "../../agent/resume_agent/chat/a2ui_schemas/proposal.json";
import cvFullJson from "../../contracts/fixtures/cv-full.json";
import expectations from "../../contracts/fixtures/expectations.json";
import { splitLines } from "../domain/cv/lines";
import { readTarget } from "../domain/cv/proposals";
import { Cv } from "../domain/cv/schema";
import { computeCoverage } from "../domain/offer/matching";
import { KeyPoints } from "../domain/offer/schema";
import { AppStoreProvider } from "../state/hooks";
import { PERSISTENCE_KEY } from "../state/persistence";
import { createAppStore } from "../state/store";
import type { StorageLike } from "../state/persistence";
import { catalog } from "./catalog";

afterEach(cleanup);

const SURFACE_ID = "test-surface";
const MATCH_FOOTER =
  "Couverte : le terme apparaît dans votre CV. Calculée sur votre CV au moment de la demande.";

interface SurfaceMessage {
  version: string;
  createSurface?: { surfaceId: string; catalogId: string };
  updateComponents?: { surfaceId: string; components: Array<Record<string, unknown>> };
  updateDataModel?: { surfaceId: string; path: string; value: Record<string, unknown> };
}

function surfaceMessages(
  components: Array<Record<string, unknown>>,
  data: Record<string, unknown>,
): SurfaceMessage[] {
  return [
    {
      version: "v0.9",
      createSurface: { surfaceId: SURFACE_ID, catalogId: catalog.id },
    },
    {
      version: "v0.9",
      updateComponents: { surfaceId: SURFACE_ID, components },
    },
    {
      version: "v0.9",
      updateDataModel: { surfaceId: SURFACE_ID, path: "/", value: data },
    },
  ];
}

function SurfaceHarness({ messages }: { messages: SurfaceMessage[] }): ReactElement {
  const actions = useA2UIActions();
  useEffect(() => {
    actions.processMessages(messages as unknown as Array<Record<string, unknown>>);
  }, [actions, messages]);
  return <A2UIRenderer surfaceId={SURFACE_ID} />;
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

function storeWithCv(cv: Cv) {
  const storage = memoryStorage({
    [PERSISTENCE_KEY]: JSON.stringify({ schemaVersion: 1, cv, offer: null }),
  });
  return createAppStore(storage);
}

function renderSurface(messages: SurfaceMessage[], cv: Cv) {
  return render(
    <A2UIProvider catalog={catalog}>
      <AppStoreProvider store={storeWithCv(cv)}>
        <SurfaceHarness messages={messages} />
      </AppStoreProvider>
    </A2UIProvider>,
  );
}

function matchData(): Record<string, unknown> {
  const cv = Cv.parse(cvFullJson);
  const keyPoints = KeyPoints.parse(expectations.offerDemo);
  const coverage = computeCoverage(cv, keyPoints);
  const subtitle = [keyPoints.jobTitle, keyPoints.company]
    .filter((part): part is string => part !== null && part.trim().length > 0)
    .join(", ");

  return {
    heading: "Correspondance avec l'offre",
    ...(subtitle.length > 0 ? { subtitle } : {}),
    summary: `${coverage.coveredCount} / ${coverage.requiredCount} compétences requises couvertes`,
    coveredCount: String(coverage.coveredCount),
    requiredCount: String(coverage.requiredCount),
    required: coverage.required,
    preferred: coverage.preferred,
    footer: MATCH_FOOTER,
  };
}

describe("real fixed A2UI surfaces", () => {
  it("renders the agent match.json tree bound to its data model with the full catalog", async () => {
    const messages = surfaceMessages(
      matchSchema as Array<Record<string, unknown>>,
      matchData(),
    );

    renderSurface(messages, Cv.parse(cvFullJson));

    expect(
      await screen.findByRole("heading", { level: 3, name: "Correspondance avec l'offre" }),
    ).toBeInTheDocument();
    expect(screen.getByText("3 / 5 compétences requises couvertes")).toBeInTheDocument();
    // `requiredList` / `preferredList` point at CoverageList children, whose
    // `items` template binds each row to `/required` or `/preferred`.
    expect(screen.getByText("React")).toBeInTheDocument();
    expect(screen.getByText("Kubernetes")).toBeInTheDocument();
    expect(screen.getByText("Docker")).toBeInTheDocument();
    // React, TypeScript, Python and Docker are covered; PostgreSQL,
    // Kubernetes, Norme FHIR and the health-sector experience are missing.
    expect(screen.getAllByText("Couverte")).toHaveLength(4);
    expect(screen.getAllByText("Manquante")).toHaveLength(4);
    expect(screen.getByText(MATCH_FOOTER)).toBeInTheDocument();
  });

  it("renders the agent proposal.json tree for a text target", async () => {
    const cv = Cv.parse(cvFullJson);
    const target = "summary";
    const current = readTarget(cv, target);
    if (current === null) {
      throw new Error("the fixture must contain the summary target");
    }
    const after = "Profil ciblé pour le poste de développeur full-stack.";
    const messages = surfaceMessages(proposalSchema as Array<Record<string, unknown>>, {
      proposalId: "proposal-test",
      target,
      targetLabel: current.label,
      kind: current.kind,
      before: current.value,
      after,
      beforeLines: splitLines(current.value),
      afterLines: splitLines(after),
    });

    renderSurface(messages, cv);

    expect(
      await screen.findByRole("heading", { level: 3, name: "Proposition de modification" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Résumé")).toBeInTheDocument();
    expect(screen.getByText(current.value)).toBeInTheDocument();
    expect(screen.getByText(after)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Accepter la proposition : Résumé" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Refuser la proposition : Résumé" })).toBeEnabled();
  });

  it("renders the agent proposal.json tree for a list target", async () => {
    const cv = Cv.parse(cvFullJson);
    const experience = cv.experiences[0];
    if (experience === undefined) {
      throw new Error("the fixture must contain an experience");
    }
    const target = `experience:${experience.id}`;
    const current = readTarget(cv, target);
    if (current === null) {
      throw new Error("the fixture must contain the experience target");
    }
    const after = "Première puce\nDeuxième puce";
    const messages = surfaceMessages(proposalSchema as Array<Record<string, unknown>>, {
      proposalId: "proposal-list",
      target,
      targetLabel: current.label,
      kind: current.kind,
      before: current.value,
      after,
      beforeLines: splitLines(current.value),
      afterLines: splitLines(after),
    });

    renderSurface(messages, cv);

    expect(
      await screen.findByRole("heading", { level: 3, name: "Proposition de modification" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Première puce")).toBeInTheDocument();
    expect(screen.getByText("Deuxième puce")).toBeInTheDocument();
    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: "Accepter la proposition : Expérience : Développeuse full-stack — Lumen Santé",
        }),
      ).toBeEnabled();
    });
  });
});
