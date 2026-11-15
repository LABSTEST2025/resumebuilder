import { describe, expect, it, vi } from "vitest";

import type { Browser } from "playwright-core";

import cvFullJson from "../../../contracts/fixtures/cv-full.json";
import { createEmptyCv } from "../../domain/cv/empty";
import { Cv } from "../../domain/cv/schema";
import { CV_DOCUMENT_CSS } from "../../features/cv-document";
import {
  BROWSER_LAUNCH_TIMEOUT_MS,
  buildCvHtml,
  escapeHtml,
  PDF_RENDER_TIMEOUT_MS,
  pdfContentDisposition,
  pdfResponse,
  type PdfBrowserEngine,
  type PdfRequest,
} from "./render-cv-pdf";

vi.mock("playwright-core", () => ({ chromium: { launch: vi.fn() } }));
vi.mock("./fonts", () => ({ loadEmbeddedFonts: vi.fn() }));

const FONTS = {
  regular: "data:font/woff2;base64,AAAA",
  semibold: "data:font/woff2;base64,BBBB",
};

function fullCv(): Cv {
  return Cv.parse(cvFullJson);
}

function fakeBrowser() {
  const page = {
    setContent: vi.fn().mockResolvedValue(undefined),
    pdf: vi.fn().mockResolvedValue(Buffer.from("%PDF")),
  };
  const context = {
    route: vi.fn().mockResolvedValue(undefined),
    newPage: vi.fn().mockResolvedValue(page),
  };
  const browser = {
    newContext: vi.fn().mockResolvedValue(context),
    close: vi.fn().mockResolvedValue(undefined),
  };
  return { browser, page };
}

/**
 * Fresh `render-cv-pdf` module and mocked `chromium.launch`, so the cached
 * sandbox capability of one test cannot leak into the next.
 */
async function loadRendererWithMockedBrowser() {
  vi.resetModules();
  const playwright = await import("playwright-core");
  const fonts = await import("./fonts");
  const launch = vi.mocked(playwright.chromium.launch);
  launch.mockReset();
  const loadFonts = vi.mocked(fonts.loadEmbeddedFonts);
  loadFonts.mockReset();
  loadFonts.mockResolvedValue(FONTS);
  return { launch, renderer: await import("./render-cv-pdf") };
}

describe("buildCvHtml", () => {
  it("embeds the fonts as data: URIs and references no external resource", () => {
    const html = buildCvHtml(fullCv(), FONTS);

    expect(html).toContain("src: url(data:font/woff2;base64,AAAA) format(\"woff2\")");
    expect(html).toContain("src: url(data:font/woff2;base64,BBBB) format(\"woff2\")");
    expect(html).not.toMatch(/(?:src|href)=["']?https?:/);
    expect(html).not.toContain("url(http");
    expect(html).toContain(CV_DOCUMENT_CSS.trim());
  });

  it("renders the shared document with the CV text escaped", () => {
    const cv = Cv.parse({
      ...fullCv(),
      personal: { ...fullCv().personal, fullName: "<script>alert(1)</script>" },
    });

    const html = buildCvHtml(cv, FONTS);

    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
  });

  it("renders an exported title from the PDF file name", () => {
    expect(buildCvHtml(fullCv(), FONTS)).toContain("<title>CV-Camille-Martin.pdf</title>");
    expect(buildCvHtml(createEmptyCv(), FONTS)).toContain("<title>CV.pdf</title>");
  });

  it("declares the restrictive print Content-Security-Policy (finding #86)", () => {
    expect(buildCvHtml(fullCv(), FONTS)).toContain(
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; font-src data:">',
    );
  });

  it("renders CV links and URLs as text, never as href or src attributes (finding #86)", () => {
    const cv = fullCv();
    expect(cv.personal.links.length).toBeGreaterThan(0);
    expect(cv.projects.some((project) => project.url.length > 0)).toBe(true);

    const html = buildCvHtml(cv, FONTS);

    expect(html).toContain("linkedin.com/in/camille-martin");
    expect(html).not.toMatch(/\s(?:href|src)=/i);
  });

  it("escapes every interpolated value", () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
  });
});

describe("renderCvPdf", () => {
  it("asks Chromium for its OS sandbox and bounds setContent to the 10 s budget", async () => {
    const { launch, renderer } = await loadRendererWithMockedBrowser();
    const { browser, page } = fakeBrowser();
    launch.mockResolvedValue(browser as unknown as Browser);

    const pdf = await renderer.renderCvPdf(fullCv());

    expect(pdf).toEqual(new Uint8Array(Buffer.from("%PDF")));
    expect(launch).toHaveBeenCalledTimes(1);
    expect(launch).toHaveBeenCalledWith({
      headless: true,
      chromiumSandbox: true,
      timeout: BROWSER_LAUNCH_TIMEOUT_MS,
    });
    expect(page.setContent).toHaveBeenCalledWith(expect.any(String), {
      waitUntil: "load",
      timeout: PDF_RENDER_TIMEOUT_MS,
    });
  });

  it("falls back to chromiumSandbox: false only when the host has no usable sandbox", async () => {
    const { launch, renderer } = await loadRendererWithMockedBrowser();
    const { browser } = fakeBrowser();
    launch
      .mockRejectedValueOnce(
        new Error("browserType.launch: Chromium sandboxing failed! No usable sandbox!"),
      )
      .mockResolvedValueOnce(browser as unknown as Browser);

    await renderer.renderCvPdf(fullCv());

    expect(launch).toHaveBeenCalledTimes(2);
    expect(launch).toHaveBeenNthCalledWith(2, {
      headless: true,
      chromiumSandbox: false,
      timeout: BROWSER_LAUNCH_TIMEOUT_MS,
    });
  });

  it("propagates any other launch failure instead of silently disabling the sandbox", async () => {
    const { launch, renderer } = await loadRendererWithMockedBrowser();
    launch.mockRejectedValue(new Error("Executable doesn't exist at /missing/chromium"));

    await expect(renderer.renderCvPdf(fullCv())).rejects.toThrow("Executable doesn't exist");
    expect(launch).toHaveBeenCalledTimes(1);
  });

  it("aborts a PDF that overruns the 10 s budget", async () => {
    const { launch, renderer } = await loadRendererWithMockedBrowser();
    const { browser, page } = fakeBrowser();
    page.pdf.mockReturnValue(new Promise(() => undefined));
    launch.mockResolvedValue(browser as unknown as Browser);

    vi.useFakeTimers();
    try {
      const rendering = renderer.renderCvPdf(fullCv());
      const rejection = expect(rendering).rejects.toThrow("PDF render timed out");
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(PDF_RENDER_TIMEOUT_MS);
      await rejection;
      expect(browser.close).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("frees the render slot when a hung launch hits the single export deadline (findings #117, #119)", async () => {
    const { renderer } = await loadRendererWithMockedBrowser();
    const engine: PdfBrowserEngine = {
      launch: vi.fn(() => new Promise<Browser>(() => undefined)),
    };
    const request: PdfRequest = { cv: fullCv() };

    vi.useFakeTimers();
    try {
      const first = pdfResponse(request, (cv) => renderer.renderCvPdf(cv, engine));
      const rejection = expect(first).rejects.toThrow("PDF render timed out");

      await vi.advanceTimersByTimeAsync(0);
      expect(engine.launch).toHaveBeenCalledWith({
        headless: true,
        chromiumSandbox: true,
        timeout: BROWSER_LAUNCH_TIMEOUT_MS,
      });

      await vi.advanceTimersByTimeAsync(PDF_RENDER_TIMEOUT_MS);
      await rejection;

      // The single slot is free again: a following export is served.
      const render = vi.fn().mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
      const second = await pdfResponse(request, render);
      expect(second.status).toBe(200);
      expect(render).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not await a hung browser.close before freeing the slot (finding #119)", async () => {
    const { renderer } = await loadRendererWithMockedBrowser();
    const { browser } = fakeBrowser();
    browser.close.mockReturnValue(new Promise<void>(() => undefined));
    const engine: PdfBrowserEngine = {
      launch: vi.fn().mockResolvedValue(browser as unknown as Browser),
    };
    const request: PdfRequest = { cv: fullCv() };

    const response = await pdfResponse(request, (cv) => renderer.renderCvPdf(cv, engine));

    expect(response.status).toBe(200);
    expect(browser.close).toHaveBeenCalledTimes(1);

    const render = vi.fn().mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
    expect((await pdfResponse(request, render)).status).toBe(200);
    expect(render).toHaveBeenCalledTimes(1);
  });
});

describe("pdfContentDisposition", () => {
  it("uses the §4.4 ASCII fallback and the UTF-8 file name", () => {
    expect(pdfContentDisposition(fullCv())).toBe(
      `attachment; filename="CV.pdf"; filename*=UTF-8''CV-Camille-Martin.pdf`,
    );
    expect(pdfContentDisposition(createEmptyCv())).toContain("filename*=UTF-8''CV.pdf");
  });

  it("percent-encodes accented names in the UTF-8 file name", () => {
    const cv = Cv.parse({
      ...fullCv(),
      personal: { ...fullCv().personal, fullName: "Élodie Dupont" },
    });

    expect(pdfContentDisposition(cv)).toContain(
      "filename*=UTF-8''CV-%C3%89lodie-Dupont.pdf",
    );
  });
});

describe("pdfResponse", () => {
  it("returns the rendered PDF with the attachment headers", async () => {
    const request: PdfRequest = { cv: fullCv() };
    const render = vi.fn().mockResolvedValue(new Uint8Array([37, 80, 68, 70]));

    const response = await pdfResponse(request, render);

    expect(render).toHaveBeenCalledWith(request.cv);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(response.headers.get("content-disposition")).toBe(
      `attachment; filename="CV.pdf"; filename*=UTF-8''CV-Camille-Martin.pdf`,
    );
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(
      new Uint8Array([37, 80, 68, 70]),
    );
  });

  it("rejects a concurrent export with 503 while one render is in flight (finding #85)", async () => {
    let finish!: (pdf: Uint8Array) => void;
    const render = vi.fn(
      () =>
        new Promise<Uint8Array>((resolve) => {
          finish = resolve;
        }),
    );
    const request: PdfRequest = { cv: fullCv() };

    const first = pdfResponse(request, render);
    expect(render).toHaveBeenCalledTimes(1);

    const rejected = await pdfResponse(request, render);

    expect(rejected.status).toBe(503);
    expect(await rejected.json()).toEqual({ error: { code: "pdf_failed" } });
    expect(render).toHaveBeenCalledTimes(1);

    finish(new Uint8Array([37, 80, 68, 70]));
    expect((await first).status).toBe(200);
  });

  it("releases the render slot when the renderer fails", async () => {
    const request: PdfRequest = { cv: fullCv() };
    const failing = vi.fn().mockRejectedValue(new Error("boom"));

    await expect(pdfResponse(request, failing)).rejects.toThrow("boom");

    const render = vi.fn().mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
    expect((await pdfResponse(request, render)).status).toBe(200);
  });
});
