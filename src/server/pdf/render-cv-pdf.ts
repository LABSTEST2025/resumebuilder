import "server-only";

import { chromium } from "playwright-core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server.edge";
import { z } from "zod";

import { pdfFileName } from "../../domain/cv/format";
import { Cv } from "../../domain/cv/schema";
import { CvDocument } from "../../features/cv-document";
import { loadEmbeddedFonts, type EmbeddedFonts } from "./fonts";
import { buildPrintCss } from "./print-css";

/** Body of `POST /api/cv/pdf` (architecture §4.4, ≤ 1 Mo). */
export const PdfRequestSchema = z.object({ cv: Cv });

export type PdfRequest = z.infer<typeof PdfRequestSchema>;

const HTML_ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escapes the few values interpolated outside React's automatic escaping. */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}

/**
 * Builds the standalone print document: the pure `CvDocument` markup plus the
 * shared CV stylesheet and the embedded font faces. Pure and unit-tested: no
 * file, network or environment access (architecture §4.4).
 */
export function buildCvHtml(cv: Cv, fonts: EmbeddedFonts): string {
  const markup = renderToStaticMarkup(createElement(CvDocument, { cv }));
  return [
    "<!doctype html>",
    '<html lang="fr">',
    "<head>",
    '<meta charset="utf-8">',
    `<title>${escapeHtml(pdfFileName(cv))}</title>`,
    `<style>${buildPrintCss(fonts)}</style>`,
    "</head>",
    "<body>",
    markup,
    "</body>",
    "</html>",
  ].join("");
}

/**
 * `Content-Disposition` of architecture §4.4: an ASCII fallback plus the
 * RFC 5987 UTF-8 file name returned by `pdfFileName` (UX §4.1.4).
 */
export function pdfContentDisposition(cv: Cv): string {
  return `attachment; filename="CV.pdf"; filename*=UTF-8''${encodeURIComponent(pdfFileName(cv))}`;
}

/**
 * Renders the CV to an A4 PDF with Chromium. The browser context is a security
 * boundary (NFR4): JavaScript is disabled and every request except the
 * in-memory document (`data:` / `about:`) is aborted, so CV data can never
 * trigger a network access.
 */
export async function renderCvPdf(cv: Cv): Promise<Uint8Array> {
  const fonts = await loadEmbeddedFonts();
  const html = buildCvHtml(cv, fonts);

  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext({ javaScriptEnabled: false });
    await context.route("**/*", async (route) => {
      const url = route.request().url();
      if (url.startsWith("data:") || url.startsWith("about:")) {
        await route.continue();
      } else {
        await route.abort();
      }
    });

    const page = await context.newPage();
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
    });
    return new Uint8Array(pdf);
  } finally {
    await browser.close();
  }
}

export type PdfRenderer = (cv: Cv) => Promise<Uint8Array>;

/**
 * Route handler behind `POST /api/cv/pdf`: renders the PDF and sets the
 * `attachment` headers. The renderer is injectable so the response contract is
 * testable without launching Chromium.
 */
export async function pdfResponse(
  request: PdfRequest,
  render: PdfRenderer = renderCvPdf,
): Promise<Response> {
  const pdf = await render(request.cv);
  const body = new ArrayBuffer(pdf.byteLength);
  new Uint8Array(body).set(pdf);
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "application/pdf",
      "content-disposition": pdfContentDisposition(request.cv),
      "cache-control": "no-store",
    },
  });
}
