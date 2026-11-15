import "server-only";

import { z } from "zod";

import { errorResponse } from "./error-response";
import { guardLocalRequest } from "./same-origin";

export { errorResponse, type ErrorBody } from "./error-response";

/** Code returned for 415/413/400 when the request itself is not usable. */
const INVALID_REQUEST = "invalid_request";
const JSON_MEDIA_TYPE = "application/json";

/**
 * Accepts `application/json` with optional parameters (`charset=utf-8`), which
 * is what browsers and `fetch` send; anything else is rejected upstream (415).
 */
function isJsonContentType(contentType: string | null): boolean {
  if (contentType === null) {
    return false;
  }
  const mediaType = contentType.split(";", 1)[0]?.trim().toLowerCase();
  return mediaType === JSON_MEDIA_TYPE;
}

/** Parses an announced `Content-Length`; an invalid header is ignored. */
function declaredLength(contentLength: string | null): number | null {
  if (contentLength === null || !/^\d+$/.test(contentLength.trim())) {
    return null;
  }
  return Number(contentLength);
}

/**
 * Reads the request body as UTF-8 text, stopping as soon as it exceeds
 * `maxBytes` (413 constated while streaming, architecture §4.4).
 * Returns `null` when the limit is crossed.
 */
async function readTextWithinLimit(req: Request, maxBytes: number): Promise<string | null> {
  if (req.body === null) {
    return "";
  }
  const reader = req.body.getReader();
  const decoder = new TextDecoder();
  let received = 0;
  let text = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) {
        break;
      }
      received += chunk.value.byteLength;
      if (received > maxBytes) {
        await reader.cancel();
        return null;
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  return text + decoder.decode();
}

export type ReadJsonBodyResult<T> =
  | { ok: true; data: T }
  | { ok: false; response: Response };

/**
 * Validates and decodes a JSON request body: 415 when the content type is not
 * JSON, 413 when the announced or streamed size exceeds `maxBytes`, 400 when
 * the JSON is unreadable or the Zod schema rejects the payload.
 */
export async function readJsonBody<T>(
  req: Request,
  schema: z.ZodType<T>,
  maxBytes: number,
): Promise<ReadJsonBodyResult<T>> {
  if (!isJsonContentType(req.headers.get("content-type"))) {
    return { ok: false, response: errorResponse(INVALID_REQUEST, 415) };
  }

  const announced = declaredLength(req.headers.get("content-length"));
  if (announced !== null && announced > maxBytes) {
    return { ok: false, response: errorResponse(INVALID_REQUEST, 413) };
  }

  const text = await readTextWithinLimit(req, maxBytes);
  if (text === null) {
    return { ok: false, response: errorResponse(INVALID_REQUEST, 413) };
  }

  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return { ok: false, response: errorResponse(INVALID_REQUEST, 400) };
  }

  const parsed = schema.safeParse(payload);
  if (!parsed.success) {
    return { ok: false, response: errorResponse(INVALID_REQUEST, 400) };
  }

  return { ok: true, data: parsed.data };
}

export interface JsonPostOptions<T> {
  schema: z.ZodType<T>;
  /** Maximum accepted body size in bytes (413 beyond it). */
  maxBytes: number;
  /** Code returned with 500 when `handle` throws unexpectedly. */
  failureCode: string;
  handle: (data: T) => Promise<Response>;
}

/**
 * Wraps a JSON route handler: request validation stays in `src/server`, so
 * each route file under `src/app/api` only holds a single call (architecture §3.1).
 */
export function handleJsonPost<T>(
  opts: JsonPostOptions<T>,
): (req: Request) => Promise<Response> {
  return async (req) => {
    // Same-origin guard shared by every local JSON route (findings #69, #73,
    // #110): a DNS-rebinding page is same-origin with the attacker's hostname,
    // so the 415 JSON-only check alone cannot stop it. `guardLocalRequest`
    // throws a `Response`, which the handler returns as-is.
    try {
      guardLocalRequest({ request: req });
    } catch (error) {
      if (error instanceof Response) {
        return error;
      }
      throw error;
    }

    const body = await readJsonBody(req, opts.schema, opts.maxBytes);
    if (!body.ok) {
      return body.response;
    }
    try {
      return await opts.handle(body.data);
    } catch {
      return errorResponse(opts.failureCode, 500);
    }
  };
}