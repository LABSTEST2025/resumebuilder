"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";

import { Alert, Button, Field, StatusText, Tag } from "../../components/ui";
import {
  INVALID_URL_MESSAGE,
  offerErrorMessage,
  textTooLongMessage,
} from "../../domain/offer/messages";
import {
  MAX_OFFER_CONTENT_LENGTH,
  type ActiveOffer,
  type OfferErrorCode,
} from "../../domain/offer/schema";
import { useAppDispatch, useAppState } from "../../state/hooks";
import { analyzeOffer, type OfferAnalysisSource } from "./analyze";
import {
  ACTIVE_OFFER_TITLE,
  ANALYZED_AT_PREFIX,
  ANALYZE_NEW_OFFER_TITLE,
  ANALYZE_OFFER_HINT,
  ANALYZE_OFFER_TITLE,
  ANALYZE_TEXT_BUTTON,
  ANALYZE_URL_BUTTON,
  ANALYZING_BUTTON,
  ANALYZING_STATUS,
  COMPANY_LABEL,
  COMPLETE_CV_HINT,
  CONTRACT_LABEL,
  CV_HIGHLIGHTS_TITLE,
  EMPTY_OFFER_TEXT,
  KEYWORDS_TITLE,
  LOCATION_LABEL,
  MISSIONS_TITLE,
  NOTHING_IDENTIFIED,
  NOT_SPECIFIED,
  OFFER_CONTENT_SUMMARY,
  PASTED_TEXT_SOURCE,
  PASTE_LABEL,
  PASTE_TOGGLE,
  PREFERRED_SKILLS_TITLE,
  REPLACES_ACTIVE_OFFER,
  REQUIRED_SKILLS_TITLE,
  SOURCE_LABEL,
  TRUNCATED_TEXT,
  TRUNCATED_TITLE,
  URL_LABEL,
  URL_PLACEHOLDER,
  characterCounterLabel,
  formatAnalyzedAt,
  offerSourceHost,
  sourceLinkLabel,
} from "./texts";

/**
 * Codes for which the interface opens the paste area and moves the focus there
 * (UX J6.1, mockup `error-fetch`). Model and agent failures keep the form as
 * it is: the offer content is not the cause (UX J8, mockup `error-model`).
 */
const PASTE_ON_ERROR: ReadonlySet<OfferErrorCode> = new Set<OfferErrorCode>([
  "url_scheme_not_allowed",
  "url_host_not_allowed",
  "fetch_unreachable",
  "fetch_timeout",
  "fetch_too_large",
  "fetch_empty",
  "text_empty",
  "text_too_long",
]);

const URL_SCHEME = /^https?:\/\//i;

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:hidden"
    />
  );
}

function UnknownValue() {
  return <span className="italic text-ink-muted">{NOT_SPECIFIED}</span>;
}

function KeyPointList({
  title,
  items,
  emptyText,
  asTags = false,
  className,
}: {
  title: string;
  items: readonly string[];
  emptyText: string;
  asTags?: boolean;
  className?: string;
}) {
  return (
    <div className={className}>
      <h3 className="mb-1 text-sm font-semibold">{title}</h3>
      {items.length === 0 ? (
        <p className="text-sm text-ink-muted">{emptyText}</p>
      ) : asTags ? (
        <ul className="flex flex-wrap gap-2">
          {items.map((item, index) => (
            <li key={`${index}-${item}`}>
              <Tag variant="highlight">{item}</Tag>
            </li>
          ))}
        </ul>
      ) : (
        <ul className="list-disc pl-5 text-sm">
          {items.map((item, index) => (
            <li key={`${index}-${item}`}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SourceValue({ offer }: { offer: ActiveOffer }) {
  const host = offerSourceHost(offer.source);
  if (host === null) {
    return <span>{PASTED_TEXT_SOURCE}</span>;
  }
  return (
    <a
      href={offer.source.kind === "url" ? offer.source.url : undefined}
      target="_blank"
      rel="noopener noreferrer"
      title={offer.source.kind === "url" ? offer.source.url : undefined}
      aria-label={sourceLinkLabel(host)}
      className="text-focus underline"
    >
      {host} <span aria-hidden="true">↗</span>
    </a>
  );
}

function ActiveOfferPanel({
  offer,
  headingRef,
}: {
  offer: ActiveOffer;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const headingId = useId();
  const keyPoints = offer.keyPoints;
  const analyzedAt = formatAnalyzedAt(offer.analyzedAt);
  const highlightsEmptyText = offer.cvWasEmpty ? COMPLETE_CV_HINT : NOTHING_IDENTIFIED;

  return (
    <section aria-labelledby={headingId} className="mt-6 border-t border-line pt-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={headingId} ref={headingRef} tabIndex={-1} className="text-lg font-semibold">
          {ACTIVE_OFFER_TITLE}
        </h2>
        {analyzedAt !== "" ? (
          <p className="text-xs text-ink-muted">
            {ANALYZED_AT_PREFIX} {analyzedAt}
          </p>
        ) : null}
      </div>

      {offer.truncated ? (
        <Alert variant="warning" title={TRUNCATED_TITLE}>
          {TRUNCATED_TEXT}
        </Alert>
      ) : null}

      <h3 className="text-xl font-semibold">
        {keyPoints.jobTitle ?? <UnknownValue />}
      </h3>

      <dl className="mb-4 mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-ink-muted">{COMPANY_LABEL}</dt>
        <dd>{keyPoints.company ?? <UnknownValue />}</dd>
        <dt className="text-ink-muted">{LOCATION_LABEL}</dt>
        <dd>{keyPoints.location ?? <UnknownValue />}</dd>
        <dt className="text-ink-muted">{CONTRACT_LABEL}</dt>
        <dd>{keyPoints.contractType ?? <UnknownValue />}</dd>
        <dt className="text-ink-muted">{SOURCE_LABEL}</dt>
        <dd>
          <SourceValue offer={offer} />
        </dd>
      </dl>

      <div className="grid grid-cols-1 gap-4 min-[900px]:grid-cols-2">
        <KeyPointList
          title={MISSIONS_TITLE}
          items={keyPoints.missions}
          emptyText={NOTHING_IDENTIFIED}
        />
        <KeyPointList
          title={REQUIRED_SKILLS_TITLE}
          items={keyPoints.requiredSkills}
          emptyText={NOTHING_IDENTIFIED}
        />
        <KeyPointList
          title={PREFERRED_SKILLS_TITLE}
          items={keyPoints.preferredSkills}
          emptyText={NOTHING_IDENTIFIED}
        />
        <KeyPointList
          title={KEYWORDS_TITLE}
          items={keyPoints.keywords}
          emptyText={NOTHING_IDENTIFIED}
          asTags
        />
        <KeyPointList
          title={CV_HIGHLIGHTS_TITLE}
          items={keyPoints.cvHighlights}
          emptyText={highlightsEmptyText}
          className="min-[900px]:col-span-2"
        />
      </div>

      <details className="mt-4">
        <summary className="cursor-pointer text-sm font-semibold">{OFFER_CONTENT_SUMMARY}</summary>
        {/* Plain React text: the offer Markdown is never interpreted as HTML
            (UX §4.2.2, ESLint `react/no-danger`). */}
        <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-1 border border-line bg-desk p-3 text-xs">
          {offer.content}
        </pre>
      </details>
    </section>
  );
}

/**
 * S2 — Offer tab (UX §4.2). The form calls only `/api/offer/analyze`; loading,
 * errors and the active offer live in the client store so switching tabs does
 * not interrupt an analysis (FR13, FR16, FR18, FR19).
 */
export function OfferPanel() {
  const cv = useAppState((state) => state.cv);
  const offer = useAppState((state) => state.offer);
  const analysis = useAppState((state) => state.analysis);
  const dispatch = useAppDispatch();

  const [url, setUrl] = useState("");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [serverTooLongCount, setServerTooLongCount] = useState<number | null>(null);
  const [announceCounter, setAnnounceCounter] = useState(false);

  const urlInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const offerHeadingRef = useRef<HTMLHeadingElement>(null);
  const focusPasteRequested = useRef(false);
  const focusOfferRequested = useRef(false);
  const inFlight = useRef(false);

  const pasteId = useId();
  const pasteCounterId = `${pasteId}-counter`;
  const pasteErrorId = `${pasteId}-error`;
  const pasteZoneId = `${pasteId}-zone`;

  const loading = analysis.status === "loading";
  const tooLong = pasteText.length > MAX_OFFER_CONTENT_LENGTH;
  const tooLongCount = tooLong ? pasteText.length : serverTooLongCount;
  const pasteBlank = pasteText.trim().length === 0;
  const bannerError =
    analysis.status === "error" && analysis.error !== null && analysis.error !== "text_too_long"
      ? analysis.error
      : null;

  // Focus the paste area after the render that opens it: either the user
  // clicked the toggle (J7.1) or a fetch/URL error opened it (J6.1).
  useEffect(() => {
    if (!focusPasteRequested.current) {
      return;
    }
    focusPasteRequested.current = false;
    textareaRef.current?.focus();
  }, [pasteOpen, analysis.status, analysis.error]);

  // UX J5.4: focus moves to the "Offre active" heading only after a successful
  // analysis, never on the initial hydration of a persisted offer.
  useEffect(() => {
    if (!focusOfferRequested.current) {
      return;
    }
    focusOfferRequested.current = false;
    offerHeadingRef.current?.focus();
  }, [offer]);

  // The counter is announced only when it crosses 45 000 or 50 000 (UX §4.2.1):
  // one render with `aria-live`, then back to a silent counter.
  useEffect(() => {
    if (!announceCounter) {
      return;
    }
    const timer = setTimeout(() => {
      setAnnounceCounter(false);
    }, 1_000);
    return () => {
      clearTimeout(timer);
    };
  }, [announceCounter]);

  function openPasteArea() {
    focusPasteRequested.current = true;
    setPasteOpen(true);
  }

  function togglePasteArea() {
    if (pasteOpen) {
      setPasteOpen(false);
      return;
    }
    openPasteArea();
  }

  function updatePasteText(value: string) {
    const previousLength = pasteText.length;
    const nextLength = value.length;
    setPasteText(value);
    setServerTooLongCount(null);
    setAnnounceCounter(
      (previousLength < 45_000 && nextLength >= 45_000) ||
        (previousLength <= MAX_OFFER_CONTENT_LENGTH && nextLength > MAX_OFFER_CONTENT_LENGTH),
    );
  }

  async function runAnalysis(source: OfferAnalysisSource, submittedTextLength?: number) {
    // FR13: a second submission must not start while one is running, even
    // before React has re-rendered the disabled buttons.
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    dispatch({ type: "offer/analysisStarted", via: source.kind });
    try {
      const result = await analyzeOffer(source, cv);
      if (result.ok) {
        focusOfferRequested.current = true;
        setUrl("");
        setUrlError(null);
        setPasteOpen(false);
        setServerTooLongCount(null);
        dispatch({ type: "offer/analysisSucceeded", offer: result.offer });
        return;
      }

      if (PASTE_ON_ERROR.has(result.error)) {
        focusPasteRequested.current = true;
        setPasteOpen(true);
      }
      if (result.error === "text_too_long" && submittedTextLength !== undefined) {
        setServerTooLongCount(submittedTextLength);
      }
      dispatch({ type: "offer/analysisFailed", error: result.error });
    } finally {
      inFlight.current = false;
    }
  }

  function handleUrlSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = url.trim();
    if (!URL_SCHEME.test(trimmed)) {
      setUrlError(INVALID_URL_MESSAGE);
      urlInputRef.current?.focus();
      return;
    }
    setUrlError(null);
    void runAnalysis({ kind: "url", url: trimmed });
  }

  function handlePasteSubmit() {
    if (pasteBlank || tooLong || loading) {
      return;
    }
    void runAnalysis({ kind: "text", text: pasteText }, pasteText.length);
  }

  function handlePasteKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      handlePasteSubmit();
    }
  }

  return (
    <section aria-label="Offre" className="min-h-full bg-paper p-4">
      <div className="w-full max-w-[var(--offer-max)]">
        <section aria-labelledby="offer-form-title" className="mb-2">
          <h2 id="offer-form-title" className="text-lg font-semibold">
            {offer === null ? ANALYZE_OFFER_TITLE : ANALYZE_NEW_OFFER_TITLE}
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            {offer === null ? ANALYZE_OFFER_HINT : REPLACES_ACTIVE_OFFER}
          </p>

          {bannerError !== null ? (
            <div className="mt-3">
              <Alert variant="error" title={offerErrorMessage(bannerError).title}>
                {offerErrorMessage(bannerError).nextStep}
              </Alert>
            </div>
          ) : null}

          <form noValidate onSubmit={handleUrlSubmit} className="mt-3">
            <div className="flex flex-wrap items-start gap-3">
              <div className="min-w-0 flex-1">
                <Field
                  label={URL_LABEL}
                  message={urlError ?? undefined}
                  messageTone="error"
                >
                  <input
                    ref={urlInputRef}
                    type="url"
                    inputMode="url"
                    autoComplete="off"
                    placeholder={URL_PLACEHOLDER}
                    value={url}
                    readOnly={loading}
                    onChange={(event) => {
                      const value = event.target.value;
                      setUrl(value);
                      if (urlError !== null && URL_SCHEME.test(value.trim())) {
                        setUrlError(null);
                      }
                    }}
                    className="min-h-10 w-full rounded-1 border border-line-strong bg-paper px-3 text-sm read-only:bg-desk"
                  />
                </Field>
              </div>
              <Button
                type="submit"
                busy={loading && analysis.via === "url"}
                disabled={loading}
                className="mt-6"
              >
                {loading && analysis.via === "url" ? (
                  <>
                    <Spinner />
                    {ANALYZING_BUTTON}
                  </>
                ) : (
                  ANALYZE_URL_BUTTON
                )}
              </Button>
            </div>
          </form>

          <Button
            variant="link"
            aria-expanded={pasteOpen}
            aria-controls={pasteZoneId}
            onClick={togglePasteArea}
            className="mt-2"
          >
            {PASTE_TOGGLE}
          </Button>

          {pasteOpen ? (
            <div id={pasteZoneId} className="mt-2 rounded-1 border border-line p-3">
              <label htmlFor={pasteId} className="text-xs font-semibold text-ink-soft">
                {PASTE_LABEL}
              </label>
              <textarea
                ref={textareaRef}
                id={pasteId}
                rows={10}
                value={pasteText}
                aria-invalid={tooLongCount !== null ? true : undefined}
                aria-describedby={
                  tooLongCount !== null
                    ? `${pasteCounterId} ${pasteErrorId}`
                    : pasteCounterId
                }
                onChange={(event) => updatePasteText(event.target.value)}
                onKeyDown={handlePasteKeyDown}
                className={[
                  "mt-1 w-full resize-y rounded-1 border border-line-strong bg-paper p-2 text-sm",
                  tooLongCount !== null ? "border-danger" : "",
                ].join(" ")}
              />
              <p
                id={pasteCounterId}
                aria-live={announceCounter ? "polite" : undefined}
                className={[
                  "mt-1 text-xs",
                  tooLongCount !== null ? "font-semibold text-danger" : "text-ink-muted",
                ].join(" ")}
              >
                {characterCounterLabel(tooLongCount ?? pasteText.length)}
              </p>
              {tooLongCount !== null ? (
                <p id={pasteErrorId} className="mt-1 text-xs font-semibold text-danger">
                  {textTooLongMessage(tooLongCount)}
                </p>
              ) : null}
              <Button
                busy={loading && analysis.via === "text"}
                disabled={loading || pasteBlank || tooLong}
                onClick={handlePasteSubmit}
                className="mt-2"
              >
                {loading && analysis.via === "text" ? (
                  <>
                    <Spinner />
                    {ANALYZING_BUTTON}
                  </>
                ) : (
                  ANALYZE_TEXT_BUTTON
                )}
              </Button>
            </div>
          ) : null}

          {loading ? (
            <div className="mt-3">
              <StatusText icon={<Spinner />}>{ANALYZING_STATUS}</StatusText>
            </div>
          ) : null}
        </section>

        {offer === null ? (
          <section aria-labelledby="offer-active-empty" className="mt-6 border-t border-line pt-5">
            <h2 id="offer-active-empty" className="text-lg font-semibold">
              {ACTIVE_OFFER_TITLE}
            </h2>
            <p className="mt-2 text-sm text-ink-muted">{EMPTY_OFFER_TEXT}</p>
          </section>
        ) : (
          <ActiveOfferPanel offer={offer} headingRef={offerHeadingRef} />
        )}
      </div>
    </section>
  );
}