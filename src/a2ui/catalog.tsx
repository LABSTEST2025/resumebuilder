"use client";

import { createCatalog } from "@copilotkit/a2ui-renderer";

import { CoverageList } from "./cards/CoverageList";
import { CoverageRow } from "./cards/CoverageRow";
import { MatchCard } from "./cards/MatchCard";
import { ProposalCard } from "./cards/ProposalCard";
import { CATALOG_ID } from "./catalog-id";
import { catalogDefinitions } from "./definitions";

/**
 * A2UI catalog used by the assistant (architecture §4.7). The basic catalog
 * supplies `Column` and `List`; the four cards below are the fixed shapes the
 * agent is allowed to render.
 */
export const catalog = createCatalog(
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
  { catalogId: CATALOG_ID, includeBasicCatalog: true },
);
