import type { NextConfig } from "next";

// Telemetry is opt-out by default (architecture §7.5, NFR4): `make e2e` builds
// with plain `next build`, so the defaults are also set here, not only in the
// npm scripts. They are server-side build/runtime flags, never browser values.
process.env.NEXT_TELEMETRY_DISABLED ??= "1";
process.env.COPILOTKIT_TELEMETRY_DISABLED ??= "true";

/**
 * Defence in depth for assistant markdown (finding #111): even if the renderer
 * regressed, the browser refuses remote images, so an injected
 * `![](https://attacker…)` cannot exfiltrate the CV. `connect-src 'self'` also
 * keeps every browser request on the application origin (NFR4). The dev
 * server's HMR websocket needs `ws:`; production does not.
 */
const CONTENT_SECURITY_POLICY = [
  "img-src 'self' data: blob:",
  process.env.NODE_ENV === "production"
    ? "connect-src 'self'"
    : "connect-src 'self' ws: wss:",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
].join("; ");

const nextConfig: NextConfig = {
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [{ key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
