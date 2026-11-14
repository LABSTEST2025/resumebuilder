import { CV_DOCUMENT_CSS } from "../../features/cv-document";
import type { EmbeddedFonts } from "./fonts";

/**
 * Print-only rules around the shared CV stylesheet (architecture §7.8):
 * embedded font faces, A4 page box and explicit break hints. The visual rules
 * themselves live in `CV_DOCUMENT_CSS`, shared with the live preview so the
 * two renders cannot drift apart.
 */
export function buildPrintCss(fonts: EmbeddedFonts): string {
  return String.raw`
@font-face {
  font-family: "Source Serif 4";
  font-style: normal;
  font-weight: 400;
  font-display: block;
  src: url(${fonts.regular}) format("woff2");
}

@font-face {
  font-family: "Source Serif 4";
  font-style: normal;
  font-weight: 600;
  font-display: block;
  src: url(${fonts.semibold}) format("woff2");
}

:root {
  --ink: #1c2833;
  --ink-soft: #3a4754;
  --font-cv: "Source Serif 4", Georgia, serif;
}

@page {
  size: A4;
  margin: 18mm;
}

html,
body {
  margin: 0;
  padding: 0;
  background: #ffffff;
}

body {
  color: var(--ink);
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
}

${CV_DOCUMENT_CSS}
`;
}
