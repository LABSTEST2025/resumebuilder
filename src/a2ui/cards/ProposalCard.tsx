"use client";

import { useEffect, useRef } from "react";

import { Button, Tag } from "../../components/ui";
import { splitLines } from "../../domain/cv/lines";
import { readTarget } from "../../domain/cv/proposals";
import { useAppDispatch, useAppState } from "../../state/hooks";
import type { Decision } from "../../state/types";
import { A2UICard } from "./A2UICard";

export interface ProposalCardProps {
  proposalId: string;
  target: string;
  /** Kept for schema compatibility; the displayed label comes from `readTarget(cv, target)`. */
  targetLabel: string;
  /** `"text"` or `"list"`; any other value renders a neutral text block. */
  kind: string;
  before: string;
  after: string;
  /** Kept for schema compatibility; bullets are derived from `before`/`after`. */
  beforeLines: string[];
  /** Kept for schema compatibility; bullets are derived from `before`/`after`. */
  afterLines: string[];
}

interface CardState {
  label: string;
  variant: "neutral" | "ok" | "warn";
  message: string | null;
}

const DECISION_STATES: Record<Decision, CardState> = {
  applying: { label: "En attente", variant: "neutral", message: null },
  accepted: { label: "✓ Acceptée", variant: "ok", message: "Le CV a été mis à jour." },
  refused: { label: "Refusée", variant: "neutral", message: "Le CV n'a pas changé." },
  stale: {
    label: "Périmée",
    variant: "warn",
    message: "Proposition périmée : le CV a changé depuis. Redemandez une proposition.",
  },
};

const PENDING_STATE: CardState = { label: "En attente", variant: "neutral", message: null };

function Content({ kind, text }: { kind: string; text: string }) {
  if (kind === "list") {
    // Render the text Accept will apply, not the payload's copy of it: a
    // divergent beforeLines/afterLines must never show different bullets than
    // the ones written to the CV (finding #55).
    const items = splitLines(text);
    if (items.length === 0) {
      return <p className="italic text-ink-muted">(vide)</p>;
    }
    return (
      <ul className="m-0 list-disc pl-4">
        {items.map((line, index) => (
          <li key={`${index}-${line}`}>{line}</li>
        ))}
      </ul>
    );
  }

  if (text.trim().length === 0) {
    return <p className="italic text-ink-muted">(vide)</p>;
  }

  // Text content (and any unexpected kind) is a plain paragraph: no list
  // semantics are invented from untrusted data.
  return <p className="whitespace-pre-wrap">{text}</p>;
}

/**
 * C2 — CV change proposal (UX §4.3.4, FR22–FR24). Accepting and refusing are
 * local store actions: no A2UI action is ever sent back to the agent (FR25).
 */
export function ProposalCard({
  proposalId,
  target,
  kind,
  before,
  after,
}: ProposalCardProps) {
  const decision = useAppState((state) => state.decisions[proposalId]);
  const dispatch = useAppDispatch();
  const statusRef = useRef<HTMLParagraphElement>(null);
  const actedRef = useRef(false);

  const view = decision === undefined ? PENDING_STATE : DECISION_STATES[decision];
  // Derive the label from the CV target Accept will resolve, never from the
  // agent-supplied targetLabel: the user must see the target actually applied
  // (finding #55). An invalid target falls back to its raw identifier.
  const label = useAppState((state) => readTarget(state.cv, target)?.label ?? target);
  const disabled = decision !== undefined;

  useEffect(() => {
    // Move focus to the result message after a user action, never on mount:
    // a card rendered with an existing decision must not steal focus.
    if (actedRef.current && view.message !== null) {
      statusRef.current?.focus();
    }
  }, [view.message]);

  function accept() {
    actedRef.current = true;
    dispatch({ type: "proposal/accept", proposal: { proposalId, target, before, after } });
  }

  function refuse() {
    actedRef.current = true;
    dispatch({ type: "proposal/refuse", proposalId });
  }

  const stateClasses =
    view.variant === "ok"
      ? "text-ok"
      : view.variant === "warn"
        ? "text-warn"
        : "text-ink-muted";

  return (
    <A2UICard title="Proposition de modification">
      <div className="mb-2 flex items-center justify-between gap-2 font-semibold">
        <span>{label}</span>
        <Tag variant={view.variant}>{view.label}</Tag>
      </div>
      <h4 className="mt-3 mb-1 text-xs text-ink-soft">Avant</h4>
      <div className="border-l-[3px] border-line-strong px-3 py-1">
        <Content kind={kind} text={before} />
      </div>
      <h4 className="mt-3 mb-1 text-xs text-ink-soft">Après</h4>
      <div className="rounded-1 bg-highlight px-3 py-2">
        <Content kind={kind} text={after} />
      </div>
      <div className="mt-3 flex gap-2">
        <Button
          variant="primary"
          disabled={disabled}
          aria-label={`Accepter la proposition : ${label}`}
          onClick={accept}
        >
          Accepter
        </Button>
        <Button
          variant="secondary"
          disabled={disabled}
          aria-label={`Refuser la proposition : ${label}`}
          onClick={refuse}
        >
          Refuser
        </Button>
      </div>
      {view.message !== null ? (
        <p
          ref={statusRef}
          role="status"
          tabIndex={-1}
          className={`mt-2 text-sm ${stateClasses}`}
        >
          {view.message}
        </p>
      ) : null}
    </A2UICard>
  );
}
