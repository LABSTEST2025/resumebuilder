import "server-only";

import type { CopilotEndpointCorsConfig, CopilotRuntimeHooks } from "@copilotkit/runtime/v2";

import { errorResponse } from "./error-response";

/** Code returned when a request targets the local runtime from another origin. */
const FORBIDDEN = "forbidden";
const JSON_MEDIA_TYPE = "application/json";

/** Hosts the application is allowed to be reached on (architecture §7.4). */
const LOCAL_HOSTNAMES = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** Same-origin navigation and the browser's own requests (Sec-Fetch-Site). */
const SAME_ORIGIN_FETCH_SITES = new Set(["same-origin", "none"]);

function isJsonContentType(contentType: string | null): boolean {
  if (contentType === null) {
    return false;
  }
  const mediaType = contentType.split(";", 1)[0]?.trim().toLowerCase();
  return mediaType === JSON_MEDIA_TYPE;
}

/** Accepts a `Host` header (with any port) only when it names loopback. */
function isLocalHost(host: string | null): boolean {
  if (host === null || host.trim() === "") {
    return false;
  }
  try {
    return LOCAL_HOSTNAMES.has(new URL(`http://${host}`).hostname.toLowerCase());
  } catch {
    return false;
  }
}

function isLocalUrl(url: string): boolean {
  try {
    return LOCAL_HOSTNAMES.has(new URL(url).hostname.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Rejects any request that does not come from the application's own local
 * origin, whatever its method. This is the shared Host/Origin part used by
 * every local route (findings #69, #73, #110).
 *
 * Two independent checks:
 * 1. `Host` (and the request URL) must be loopback: this blocks DNS rebinding,
 *    where a hostile page is same-origin with the attacker's hostname.
 * 2. `Sec-Fetch-Site` and `Origin`, when present, must be same-origin: this
 *    blocks a page from another site driving the local agent.
 */
export function guardLocalRequest({ request }: { request: Request }): void {
  const host = request.headers.get("host") ?? new URL(request.url).host;
  if (!isLocalHost(host) || !isLocalUrl(request.url)) {
    throw errorResponse(FORBIDDEN, 403);
  }

  const fetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (
    fetchSite !== undefined &&
    fetchSite !== "" &&
    !SAME_ORIGIN_FETCH_SITES.has(fetchSite)
  ) {
    throw errorResponse(FORBIDDEN, 403);
  }

  // Next.js normalizes `request.url` to `localhost` even when the browser uses
  // `127.0.0.1`, so the trusted origin is rebuilt from the validated Host
  // header, which is what the browser actually sent.
  const origin = request.headers.get("origin");
  if (origin !== null && origin !== `http://${host}`) {
    throw errorResponse(FORBIDDEN, 403);
  }
}

/**
 * Full guard of the CopilotKit runtime: `guardLocalRequest` plus the JSON-only
 * rule, so a simple `text/plain` request is rejected before the runtime parses
 * it. JSON routes keep their own 415 check (`readJsonBody`) instead.
 */
export function guardSameOriginRequest({ request }: { request: Request }): void {
  guardLocalRequest({ request });

  if (request.method === "POST" && !isJsonContentType(request.headers.get("content-type"))) {
    throw errorResponse(FORBIDDEN, 403);
  }
}

/**
 * CORS for the CopilotKit runtime: an empty allow-list means no
 * `Access-Control-Allow-Origin` header is ever emitted, for preflights and
 * normal responses alike. Same-origin clients need none; foreign pages get
 * blocked by the browser.
 */
export const SAME_ORIGIN_CORS = { origin: [] as string[] } satisfies CopilotEndpointCorsConfig;

/** Hook set handed to `createCopilotEndpoint` (architecture §4.4, §7.4). */
export const SAME_ORIGIN_HOOKS = { onRequest: guardSameOriginRequest } satisfies CopilotRuntimeHooks;
