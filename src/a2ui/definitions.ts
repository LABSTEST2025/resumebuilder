// `ChildListSchema` is the protocol v0.9 schema. The renderer only re-exports
// the v1.0 variant (`ChildListSchemaV1`), so this package is declared as a
// direct dependency pinned to the renderer's own version (finding #51).
import { ChildListSchema } from "@a2ui/web_core/v0_9";
import { DynamicStringListSchema, DynamicStringSchema } from "@copilotkit/a2ui-renderer";
import { z } from "zod";

/**
 * A2UI catalog contract (architecture §4.7). The Python agent builds surfaces
 * from the same fixed shapes; the React renderers live in `catalog.tsx`.
 *
 * Every text prop is a `DynamicStringSchema` so the agent can bind it to its
 * data model. `status` and `kind` stay plain strings: an unexpected value must
 * reach the renderer and fall back to a neutral rendering instead of failing
 * the whole surface validation.
 */
export const catalogDefinitions = {
  MatchCard: {
    description:
      "Carte de correspondance CV / offre : sous-titre, résumé, comptes, listes de compétences requises et appréciées, pied de carte.",
    props: z.object({
      heading: DynamicStringSchema,
      subtitle: DynamicStringSchema.optional(),
      summary: DynamicStringSchema,
      coveredCount: DynamicStringSchema,
      requiredCount: DynamicStringSchema,
      footer: DynamicStringSchema,
      requiredList: z.string(),
      preferredList: z.string(),
    }),
  },
  CoverageList: {
    description:
      "Liste de compétences couvertes ou manquantes, avec son titre et le texte affiché quand elle est vide.",
    props: z.object({
      heading: DynamicStringSchema,
      emptyText: DynamicStringSchema,
      items: ChildListSchema,
    }),
  },
  CoverageRow: {
    description: "Une compétence et son statut : couverte ou manquante.",
    props: z.object({
      label: DynamicStringSchema,
      status: DynamicStringSchema,
    }),
  },
  ProposalCard: {
    description:
      "Proposition de modification d'une cible du CV : cible, avant / après et boutons Accepter / Refuser.",
    props: z.object({
      proposalId: DynamicStringSchema,
      target: DynamicStringSchema,
      targetLabel: DynamicStringSchema,
      kind: DynamicStringSchema,
      before: DynamicStringSchema,
      after: DynamicStringSchema,
      beforeLines: DynamicStringListSchema,
      afterLines: DynamicStringListSchema,
    }),
  },
};
