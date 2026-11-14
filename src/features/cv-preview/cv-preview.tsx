"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { Button } from "../../components/ui";
import { isCvEmpty } from "../../domain/cv/blank";
import { pdfFileName } from "../../domain/cv/format";
import { useAppState } from "../../state/hooks";
import { CvDocument, CV_DOCUMENT_CSS } from "../cv-document";
import { cvDocumentFont } from "./cv-font";
import { paginate } from "./paginate";
import {
  EMPTY_PREVIEW_TEXT,
  EXPORT_BUSY_LABEL,
  EXPORT_EMPTY_TEXT,
  EXPORT_ERROR_TEXT,
  EXPORT_LABEL,
  PREVIEW_TITLE,
  exportDoneText,
  pageCaption,
  pageCountLabel,
} from "./texts";

/** A4 in CSS millimetres (96 dpi); the browser uses the same conversion. */
const MM_TO_PX = 96 / 25.4;
const SHEET_WIDTH = 210 * MM_TO_PX;
const SHEET_HEIGHT = 297 * MM_TO_PX;
const PAGE_MARGIN_MM = 18;
const PAGE_CONTENT_HEIGHT = (297 - 2 * PAGE_MARGIN_MM) * MM_TO_PX;
/** Horizontal padding of the scroll area (24 px on each side, UX §4.1.1). */
const PREVIEW_PADDING = 48;
const MIN_SCALE = 0.2;
const DONE_STATUS_MS = 6000;
/** UX §4.1.3: the accepted block stays highlighted for 2 s. */
const HIGHLIGHT_MS = 2000;

const useIsomorphicLayoutEffect =
  typeof window === "undefined" ? useEffect : useLayoutEffect;

type ExportState = "idle" | "busy" | "done" | "error";

interface A4SheetProps {
  page: number;
  count: number;
  scale: number;
  /**
   * Height of the slice `paginate` gave this page (layout px). The wrapper is
   * clipped to it so the next page's first block cannot show through the blank
   * space left at the bottom of a short page (UX §4.1.3 "jamais de ligne
   * coupée"). Omitted for the empty-CV placeholder, which fills the sheet.
   */
  clipHeight?: number;
  children: ReactNode;
}

/** One A4 sheet plus its "Page n sur N" caption (UX §4.1.3). */
function A4Sheet({ page, count, scale, clipHeight, children }: A4SheetProps) {
  return (
    <div className="flex flex-col items-center gap-2">
      <div style={{ width: SHEET_WIDTH * scale, height: SHEET_HEIGHT * scale, flex: "none" }}>
        <article
          aria-label={`Aperçu de la page ${page} sur ${count}`}
          aria-hidden={page > 1 ? true : undefined}
          className="overflow-hidden bg-paper shadow-page"
          style={{
            width: SHEET_WIDTH,
            height: SHEET_HEIGHT,
            padding: `${PAGE_MARGIN_MM}mm`,
            transform: `scale(${scale})`,
            transformOrigin: "top left",
          }}
        >
          <div
            data-preview-clip=""
            className={`w-full overflow-hidden ${clipHeight === undefined ? "h-full" : ""}`}
            style={clipHeight === undefined ? undefined : { height: clipHeight }}
          >
            {children}
          </div>
        </article>
      </div>
      <p className="m-0 text-xs text-ink-muted">{pageCaption(page, count)}</p>
    </div>
  );
}

/** Where one preview page starts and how tall its content slice is (layout px). */
interface PageSpan {
  offset: number;
  height: number;
}

/**
 * Measures block tops in the first copy of the document. The article is
 * CSS-transformed by `scale`, which `getBoundingClientRect` applies, so
 * distances are divided by the scale to work in layout pixels. Heights are the
 * distances between consecutive block tops so margins are included; `paginate`
 * then only has to add them up.
 *
 * A page is clipped from its first block to the next page's first block (or the
 * document end for the last page), not to the full page height: `paginate` may
 * end a page early to keep a heading with the block that follows it, and the
 * blank space must not reveal the next page's content.
 */
function measurePageSpans(container: HTMLElement, scale: number): PageSpan[] | null {
  const documentElement = container.querySelector<HTMLElement>(".cv-document");
  if (documentElement === null) {
    return null;
  }

  const factor = scale > 0 ? scale : 1;
  const documentRect = documentElement.getBoundingClientRect();
  const blocks = Array.from(documentElement.querySelectorAll<HTMLElement>("[data-block]"));
  if (blocks.length === 0) {
    return [{ offset: 0, height: documentRect.height / factor }];
  }

  const documentTop = documentRect.top;
  const tops = blocks.map((block) => (block.getBoundingClientRect().top - documentTop) / factor);
  const heights = blocks.map((block, index) => {
    const next = tops[index + 1];
    const height =
      next === undefined ? block.getBoundingClientRect().height / factor : next - (tops[index] ?? 0);
    return Math.max(0, height);
  });
  const keepWithNext = blocks.map((block) => block.hasAttribute("data-keep-with-next"));
  const pages = paginate(heights, keepWithNext, PAGE_CONTENT_HEIGHT);

  return pages.map((page, pageIndex) => {
    const offset = tops[page[0] ?? 0] ?? 0;
    const nextPage = pages[pageIndex + 1];
    const end = nextPage === undefined ? documentRect.height / factor : (tops[nextPage[0] ?? 0] ?? 0);
    return { offset, height: Math.max(0, end - offset) };
  });
}

/**
 * S1 preview (UX §4.1.3 / §4.1.4): the A4 sheet pages, the page count, the
 * export button and its status. It never generates the PDF itself: the blob
 * comes from `POST /api/cv/pdf` (architecture §3.1 T-PREVIEW).
 */
export function CvPreview() {
  const cv = useAppState((state) => state.cv);
  const lastAccepted = useAppState((state) => state.lastAccepted);
  const empty = isCvEmpty(cv);
  const scrollRef = useRef<HTMLDivElement>(null);
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [scale, setScale] = useState(1);
  const [pageSpans, setPageSpans] = useState<PageSpan[]>([{ offset: 0, height: 0 }]);
  const [fontsReady, setFontsReady] = useState(false);
  const [exportState, setExportState] = useState<ExportState>("idle");
  const [doneText, setDoneText] = useState("");
  const [highlight, setHighlight] = useState<{ target: string; nonce: number } | null>(null);
  const [lastHighlightNonce, setLastHighlightNonce] = useState<number | null>(null);

  // FR23: after an accepted proposal, highlight the changed block for 2 s.
  // Adjusting state during render (React docs) is what restarts the delay on a
  // second acceptance without a cascading effect render.
  if (lastAccepted !== null && lastAccepted.nonce !== lastHighlightNonce) {
    setLastHighlightNonce(lastAccepted.nonce);
    setHighlight({ target: lastAccepted.target, nonce: lastAccepted.nonce });
  }

  useEffect(() => {
    if (highlight === null) {
      return;
    }
    const timer = setTimeout(() => setHighlight(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [highlight]);

  // Scale the sheet to the preview width, never above 1 (UX §4.1.1).
  useIsomorphicLayoutEffect(() => {
    const element = scrollRef.current;
    if (element === null) {
      return;
    }

    const update = () => {
      const available = element.clientWidth - PREVIEW_PADDING;
      setScale(Math.min(1, Math.max(MIN_SCALE, available / SHEET_WIDTH)));
    };

    update();
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Web fonts change line heights: paginate once they are ready.
  useEffect(() => {
    let cancelled = false;
    const fonts = typeof document === "undefined" ? undefined : document.fonts;
    if (fonts === undefined) {
      return;
    }
    fonts.ready
      .then(() => {
        if (!cancelled) {
          setFontsReady(true);
        }
      })
      .catch(() => {
        // A font failure keeps the fallback metrics; the default page is used.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useIsomorphicLayoutEffect(() => {
    if (empty) {
      setPageSpans([{ offset: 0, height: 0 }]);
      return;
    }
    const container = scrollRef.current;
    if (container === null) {
      return;
    }
    const spans = measurePageSpans(container, scale);
    if (spans !== null && spans.length > 0) {
      setPageSpans(spans);
    }
  }, [cv, empty, fontsReady, scale]);

  useEffect(() => {
    return () => {
      if (statusTimer.current !== null) {
        clearTimeout(statusTimer.current);
      }
    };
  }, []);

  const exportPdf = useCallback(async () => {
    setExportState("busy");
    setDoneText("");
    try {
      const response = await fetch("/api/cv/pdf", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ cv }),
      });
      if (!response.ok) {
        throw new Error("pdf_failed");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = pdfFileName(cv);
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);

      setDoneText(exportDoneText(pdfFileName(cv)));
      setExportState("done");
      if (statusTimer.current !== null) {
        clearTimeout(statusTimer.current);
      }
      statusTimer.current = setTimeout(() => {
        setExportState("idle");
        setDoneText("");
      }, DONE_STATUS_MS);
    } catch {
      setExportState("error");
    }
  }, [cv]);

  const busy = exportState === "busy";
  const statusText =
    empty && !busy
      ? EXPORT_EMPTY_TEXT
      : exportState === "done"
        ? doneText
        : exportState === "error"
          ? EXPORT_ERROR_TEXT
          : "";

  return (
    <section
      aria-label={PREVIEW_TITLE}
      className={`flex min-w-0 flex-1 flex-col bg-desk ${cvDocumentFont.variable}`}
    >
      <style>{CV_DOCUMENT_CSS}</style>
      <div className="sticky top-0 z-10 flex shrink-0 items-center gap-3 bg-desk px-6 py-3">
        <h2 className="m-0 whitespace-nowrap text-sm font-semibold">{PREVIEW_TITLE}</h2>
        <span className="whitespace-nowrap text-xs text-ink-muted">
          {pageCountLabel(pageSpans.length)}
        </span>
        <span className="flex-1" />
        <p
          role="status"
          className={`m-0 text-xs ${exportState === "error" ? "text-danger" : "text-ink-muted"}`}
        >
          {statusText}
        </p>
        <Button onClick={exportPdf} disabled={empty} busy={busy}>
          {busy ? EXPORT_BUSY_LABEL : EXPORT_LABEL}
        </Button>
      </div>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto px-6 pb-6">
        <div className="flex flex-col items-center gap-6 pt-3">
          {empty ? (
            <A4Sheet page={1} count={1} scale={scale}>
              <div
                className="grid h-full place-items-center px-6 text-center text-sm text-ink-muted"
                style={{ fontFamily: "var(--font-ui)" }}
              >
                {EMPTY_PREVIEW_TEXT}
              </div>
            </A4Sheet>
          ) : (
            pageSpans.map((span, index) => (
              <A4Sheet
                key={index}
                page={index + 1}
                count={pageSpans.length}
                scale={scale}
                clipHeight={span.height}
              >
                <div style={{ transform: `translateY(-${span.offset}px)` }}>
                  <CvDocument cv={cv} highlight={highlight?.target ?? null} />
                </div>
              </A4Sheet>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
