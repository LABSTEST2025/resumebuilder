import { defineConfig } from "@playwright/test";

import { ports, urls } from "./e2e/ports";

const CANARY = "e2e-canary-0123456789abcdef";

const stackA: Record<string, string> = {
  AGENT_PORT: String(ports.agentA),
  AGENT_URL: `${urls.agentA}/`,
  AGENT_LOG: "test-results/agent-a.log",
  NEXT_PORT: String(ports.nextA),
  LLM_MODE: "fake",
  OFFER_FETCH_ALLOW_LOCALHOST: "1",
  OPENROUTER_API_KEY: CANARY,
  FIRECRAWL_API_KEY: "",
  NEXT_TELEMETRY_DISABLED: "1",
  COPILOTKIT_TELEMETRY_DISABLED: "true",
};

const stackB: Record<string, string> = {
  AGENT_PORT: String(ports.agentB),
  AGENT_URL: `${urls.agentB}/`,
  AGENT_LOG: "test-results/agent-b.log",
  NEXT_PORT: String(ports.nextB),
  LLM_MODE: "fake",
  OFFER_FETCH_ALLOW_LOCALHOST: "0",
  OPENROUTER_API_KEY: "",
  FIRECRAWL_API_KEY: "",
  NEXT_TELEMETRY_DISABLED: "1",
  COPILOTKIT_TELEMETRY_DISABLED: "true",
};

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  retries: 0,
  workers: 1,
  use: {
    viewport: { width: 1280, height: 720 },
  },
  // Each spec runs on the stack it needs: ssrf-default.spec.ts only on stack B (localhost option
  // off); the specs that need stack A (localhost fixtures, canary key) only on main. The others
  // run on both. Declared here rather than with test.skip so no run reports skipped tests.
  projects: [
    {
      name: "main",
      use: { baseURL: urls.nextA },
      testIgnore: /ssrf-default\.spec\.ts$/,
    },
    {
      name: "ssrf-default",
      use: { baseURL: urls.nextB },
      testIgnore: /(a11y|injection|offer|privacy)\.spec\.ts$/,
    },
  ],
  webServer: [
    {
      command: "node e2e/fixtures/serve.mjs",
      url: `${urls.fixtures}/offers/offre-lumen.html`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { PORT: String(ports.fixtures) },
    },
    {
      command: "node scripts/e2e-stack.mjs",
      url: `${urls.nextA}/`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: stackA,
    },
    {
      command: "node scripts/e2e-stack.mjs",
      url: `${urls.nextB}/`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: stackB,
    },
  ],
});
