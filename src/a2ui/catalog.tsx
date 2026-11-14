"use client";

import { basicCatalog, createCatalog, filterCatalog } from "@copilotkit/a2ui-renderer";

import { CoverageList } from "./cards/CoverageList";
import { CoverageRow } from "./cards/CoverageRow";
import { MatchCard } from "./cards/MatchCard";
import { ProposalCard } from "./cards/ProposalCard";
import { CATALOG_ID } from "./catalog-id";
import { catalogDefinitions } from "./definitions";

/**
 * Basic layout components the fixed cards rely on. Everything else from the
 * basic catalog is deliberately left out: Image, Video and AudioPlayer load
 * arbitrary URLs, and Button/TextField/CheckBox dispatch A2UI actions to the
 * agent. The cards only need containers, so registering anything more would
 * add reachable components the surfaces never use (finding #54).
 */
const LAYOUT_COMPONENTS = new Set(["Column", "List"]);

const layoutCatalog = filterCatalog(basicCatalog, (name) => LAYOUT_COMPONENTS.has(name));

const cardsCatalog = createCatalog(
  catalogDefinitions,
  {
    MatchCard: ({ props, children }) => (
      <MatchCard
        heading={props.heading}
        subtitle={props.subtitle}
        summary={props.summary}
        coveredCount={props.coveredCount}
        requiredCount={props.requiredCount}
        footer={props.footer}
        requiredList={props.requiredList ? children(props.requiredList) : null}
        preferredList={props.preferredList ? children(props.preferredList) : null}
      />
    ),
    CoverageList: ({ props, children }) => (
      <CoverageList
        heading={props.heading}
        emptyText={props.emptyText}
        items={
          Array.isArray(props.items)
            ? props.items.map((item) =>
                typeof item === "string" ? children(item) : children(item.id, item.basePath),
              )
            : []
        }
      />
    ),
    CoverageRow: ({ props }) => <CoverageRow label={props.label} status={props.status} />,
    ProposalCard: ({ props }) => (
      <ProposalCard
        proposalId={props.proposalId}
        target={props.target}
        targetLabel={props.targetLabel}
        kind={props.kind}
        before={props.before}
        after={props.after}
        beforeLines={props.beforeLines}
        afterLines={props.afterLines}
      />
    ),
  },
  { catalogId: CATALOG_ID },
);

/**
 * A2UI catalog used by the assistant (architecture §4.7). It is built without
 * the basic catalog, then `Column` and `List` are added from it. The four cards
 * below are the fixed shapes the agent is allowed to render.
 */
export const catalog = cardsCatalog.withEntries(
  [...cardsCatalog.components.values(), ...layoutCatalog.components.values()],
  // Column/List do not call basic functions; leave them out as well.
  [...cardsCatalog.functions.values()],
);
