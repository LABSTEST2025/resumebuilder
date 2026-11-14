import type { NextConfig } from "next";

// Telemetry is opt-out by default (architecture §7.5, NFR4): `make e2e` builds
// with plain `next build`, so the defaults are also set here, not only in the
// npm scripts. They are server-side build/runtime flags, never browser values.
process.env.NEXT_TELEMETRY_DISABLED ??= "1";
process.env.COPILOTKIT_TELEMETRY_DISABLED ??= "true";

const nextConfig: NextConfig = {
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
