import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** The two Source Serif 4 weights used by the CV, as `data:` URIs. */
export interface EmbeddedFonts {
  /** 400, body text. */
  readonly regular: string;
  /** 600, name and section titles. */
  readonly semibold: string;
}

const FONT_DIRECTORY = join(process.cwd(), "public", "fonts");

async function asDataUri(fileName: string): Promise<string> {
  const bytes = await readFile(join(FONT_DIRECTORY, fileName));
  return `data:font/woff2;base64,${bytes.toString("base64")}`;
}

let cached: Promise<EmbeddedFonts> | undefined;

/**
 * Loads and caches the exact font files `next/font/local` serves to the
 * preview, so the PDF embeds the same bytes and makes no external request
 * (architecture §2 "Police CV", NFR4).
 */
export function loadEmbeddedFonts(): Promise<EmbeddedFonts> {
  cached ??= (async () => ({
    regular: await asDataUri("source-serif-4-latin-400-normal.woff2"),
    semibold: await asDataUri("source-serif-4-latin-600-normal.woff2"),
  }))();
  return cached;
}
