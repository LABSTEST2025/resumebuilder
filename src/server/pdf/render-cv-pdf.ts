import "server-only";

import { chromium, type Browser } from "playwright-core";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server.edge";
import { z } from "zod";

import { pdfFileName } from "../../domain/cv/format";
import { Cv } from "../../domain/cv/schema";
import { CvDocument } from "../../features/cv-document";
import { errorResponse } from "../http/json-route";
import { loadEmbeddedFonts, type EmbeddedFonts } from "./fonts";
import { buildPrintCss } from "./print-css";

/** Body of `POST /api/cv/pdf` (architecture §4.4, ≤ 1 Mo). */
export const PdfRequestSchema = z.object({ cv: Cv });

/**
 * Single failure code of `POST /api/cv/pdf` (architecture §4.4). UX §4.1.4
 * shows the same « L'export a échoué » status for every export failure, so the
 * busy rejection below needs no new code or message.
 */
export const PDF_FAILURE_CODE = "pdf_failed";

/** Architecture §7.7: one export gets 10 s, from layout to PDF bytes. */
export const PDF_RENDER_TIMEOUT_MS = 10_000;

/** Message of the single export deadline (findings #117 and #119). */
const PDF_TIMEOUT_MESSAGE = "PDF render timed out";

/**
 * Short bound for `chromium.launch` (findings #117 and #119). The launch is
 * part of the export budget, and Playwright's default (180 s per attempt, two
 * attempts on the first export) would vastly exceed it.
 */
export const BROWSER_LAUNCH_TIMEOUT_MS = 5_000;

/**
 * At most one Chromium renders at a time (finding #85): the loopback route is
 * reachable by any local process, so unbounded exports could exhaust CPU and
 * memory. A second concurrent request is rejected immediately with 503 instead
 * of queueing, keeping the route's latency bounded (architecture R14 accepts
 * one browser per export).
 */
const MAX_CONCURRENT_RENDERS = 1;

let activeRenders = 0;

/** CSP of the print document (finding #86, see `buildCvHtml`). */
export const CV_CONTENT_SECURITY_POLICY =
  "default-src 'none'; style-src 'unsafe-inline'; font-src data:";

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
 *
 * The CSP meta is defence in depth (finding #86): `context.route` intercepts
 * HTTP(S) but not every scheme (`file:`, for example), so if `CvDocument` ever
 * emitted an `href`/`src` from CV data, this policy would still refuse the
 * fetch. `CvDocument` currently renders links as plain text; the regression
 * test in `render-cv-pdf.test.ts` keeps it that way.
 */
export function buildCvHtml(cv: Cv, fonts: EmbeddedFonts): string {
  const markup = renderToStaticMarkup(createElement(CvDocument, { cv }));
  return [
    "<!doctype html>",
    '<html lang="fr">',
    "<head>",
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="${CV_CONTENT_SECURITY_POLICY}">`,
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
 * Chromium's own wording when the host cannot give the renderer an OS sandbox
 * (Playwright surfaces both lines in the launch error).
 */
const SANDBOX_UNAVAILABLE = /No usable sandbox|Chromium sandboxing failed/i;

/**
 * Whether this host accepted `chromiumSandbox: true`; `undefined` until the
 * first launch, since it is a property of the machine, not of the request.
 */
let sandboxSupported: boolean | undefined;

/**
 * The browser operations Chromium needs, behind an interface so tests can
 * simulate a hung launch or close without a real process (finding #119).
 */
export interface PdfBrowserEngine {
  launch(options: {
    headless: boolean;
    chromiumSandbox: boolean;
    timeout: number;
  }): Promise<Browser>;
}

const PLAYWRIGHT_ENGINE: PdfBrowserEngine = {
  launch: (options) => chromium.launch(options),
};

/**
 * Launches Chromium with its OS sandbox when the host allows it (finding #84).
 *
 * Playwright defaults `chromiumSandbox` to `false`, which runs Chromium with
 * `--no-sandbox` as the Next server user. Some hosts cannot provide a sandbox:
 * Ubuntu 23.10+ AppArmor restricting unprivileged user namespaces, or a
 * container without the needed privileges; Chromium then refuses to start with
 * "No usable sandbox". Only that documented failure falls back to
 * `chromiumSandbox: false`; every other launch error is propagated so a
 * misconfiguration is not silently masked. The probe only costs something on
 * the first export of a process.
 */
async function launchBrowser(engine: PdfBrowserEngine): Promise<Browser> {
  if (sandboxSupported !== false) {
    try {
      const browser = await engine.launch({
        headless: true,
        chromiumSandbox: true,
        timeout: BROWSER_LAUNCH_TIMEOUT_MS,
      });
      sandboxSupported = true;
      return browser;
    } catch (error) {
      if (!SANDBOX_UNAVAILABLE.test(error instanceof Error ? error.message : String(error))) {
        throw error;
      }
      sandboxSupported = false;
    }
  }
  return engine.launch({
    headless: true,
    chromiumSandbox: false,
    timeout: BROWSER_LAUNCH_TIMEOUT_MS,
  });
}

/**
 * Bounds the whole launch-to-PDF sequence with one deadline (findings #117 and
 * #119). `page.pdf` has no timeout option in Playwright, and `launch`,
 * `newContext`, `newPage` and `setContent` each have their own unbounded
 * failure modes, so the budget is enforced around the sequence rather than per
 * step.
 *
 * When the deadline wins, the losing operation keeps running; its eventual
 * rejection is swallowed by the caller so it cannot surface as an unhandled
 * rejection.
 */
async function withTimeout<T>(
  operation: Promise<T>,
  timeoutMs: number,
  message: string,
  onTimeout: () => void,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      onTimeout();
      reject(new Error(message));
    }, timeoutMs);
  });
  try {
    return await Promise.race([operation, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Renders the CV to an A4 PDF with Chromium. The browser context is a security
 * boundary (NFR4): JavaScript is disabled and every request except the
 * in-memory document (`data:` / `about:`) is aborted, so CV data can never
 * trigger a network access.
 *
 * The entire launch-to-PDF sequence shares one 10 s deadline (findings #117
 * and #119). `browser.close()` is started in the background and never awaited:
 * a browser that hangs while closing must not keep the single render slot
 * taken, or every later export would get 503 until the process restarts.
 */
export async function renderCvPdf(
  cv: Cv,
  engine: PdfBrowserEngine = PLAYWRIGHT_ENGINE,
): Promise<Uint8Array> {
  const fonts = await loadEmbeddedFonts();
  const html = buildCvHtml(cv, fonts);

  let browser: Browser | null = null;
  let closeStarted = false;
  let timedOut = false;

  function closeBrowser(): void {
    if (browser === null || closeStarted) {
      return;
    }
    closeStarted = true;
    // Never await: a stuck close must not hold the render slot.
    void browser.close().catch(() => undefined);
  }

  const rendering = (async () => {
    browser = await launchBrowser(engine);
    if (timedOut) {
      // The deadline fired while the launch was pending: close this browser at
      // once instead of letting it run with no owner.
      closeBrowser();
      throw new Error(PDF_TIMEOUT_MESSAGE);
    }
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
    await page.setContent(html, { waitUntil: "load", timeout: PDF_RENDER_TIMEOUT_MS });
    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
    });
    return new Uint8Array(pdf);
  })();

  // If the deadline wins, the rendering continues in the background; its
  // eventual rejection must not become an unhandled rejection.
  void rendering.catch(() => undefined);

  try {
    return await withTimeout(rendering, PDF_RENDER_TIMEOUT_MS, PDF_TIMEOUT_MESSAGE, () => {
      timedOut = true;
      closeBrowser();
    });
  } finally {
    closeBrowser();
  }
}

export type PdfRenderer = (cv: Cv) => Promise<Uint8Array>;

/**
 * Route handler behind `POST /api/cv/pdf`: renders the PDF and sets the
 * `attachment` headers. The renderer is injectable so the response contract is
 * testable without launching Chromium. A concurrent export is rejected with
 * 503 while one render holds the single slot (finding #85).
 */
export async function pdfResponse(
  request: PdfRequest,
  render: PdfRenderer = renderCvPdf,
): Promise<Response> {
  if (activeRenders >= MAX_CONCURRENT_RENDERS) {
    return errorResponse(PDF_FAILURE_CODE, 503);
  }
  activeRenders += 1;
  try {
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
  } finally {
    activeRenders -= 1;
  }
}
