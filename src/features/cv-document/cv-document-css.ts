/**
 * Single stylesheet of the CV sheet (architecture §3.1 T-DOC, §7.8).
 *
 * The live preview and the PDF must never diverge, so both render exactly this
 * string: the preview injects it and `src/server/pdf/print-css.ts` appends only
 * the `@font-face` and `@page` rules. Keep every visual CV rule here, including
 * the pagination hints (`data-block`, `data-keep-with-next`).
 *
 * The reference design values come from UX §4.1.3 / §8.2: pt units at scale 1,
 * Source Serif 4, ink colours inherited from the app tokens.
 */
export const CV_DOCUMENT_CSS = String.raw`
.cv-document {
  --cv-ink: var(--ink, #1c2833);
  --cv-ink-soft: var(--ink-soft, #3a4754);
  margin: 0;
  font-family: var(--font-cv, "Source Serif 4", Georgia, serif);
  font-size: 10pt;
  line-height: 1.35;
  color: var(--cv-ink);
}

.cv-document .cv-name {
  margin: 0;
  font-size: 22pt;
  font-weight: 600;
  line-height: 1.1;
}

.cv-document .cv-title {
  margin: 0.2em 0 0.4em;
  font-size: 12pt;
  color: var(--cv-ink-soft);
}

.cv-document .cv-contact {
  margin: 0 0 0.8em;
}

.cv-document .cv-h {
  margin: 1em 0 0.5em;
  padding-bottom: 0.15em;
  border-bottom: 0.5pt solid var(--cv-ink);
  font-size: 11pt;
  font-weight: 600;
  font-variant: normal;
  letter-spacing: normal;
  text-transform: none;
}

.cv-document .cv-entry {
  margin-bottom: 0.7em;
}

.cv-document .cv-line {
  display: flex;
  justify-content: space-between;
  gap: 1em;
}

.cv-document .cv-line strong {
  font-weight: 600;
}

.cv-document .cv-sub {
  margin: 0;
  font-style: italic;
}

.cv-document .cv-p {
  margin: 0 0 0.4em;
  white-space: pre-wrap;
}

/* FR23: the block changed by an accepted proposal (preview only). */
.cv-document .cv-highlight {
  background: var(--highlight, #fbe77a);
}

.cv-document .cv-bullet {
  position: relative;
  margin: 0.2em 0 0;
  padding-left: 1.2em;
  white-space: pre-wrap;
}

.cv-document .cv-bullet::before {
  content: "\2022";
  position: absolute;
  left: 0.3em;
}

.cv-document [data-block] {
  break-inside: avoid;
  page-break-inside: avoid;
}

.cv-document [data-keep-with-next] {
  break-after: avoid;
  page-break-after: avoid;
}
`;
