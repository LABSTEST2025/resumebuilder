import { defineConfig } from "@playwright/test";

const CANARY = "e2e-canary-0123456789abcdef";

const stackA: Record<string, string> = {
  AGENT_PORT: "8210",
  AGENT_URL: "http://127.0.0.1:8210/",
  AGENT_LOG: "test-results/agent-a.log",
  NEXT_PORT: "3110",
  LLM_MODE: "fake",
  OFFER_FETCH_ALLOW_LOCALHOST: "1",
  OPENROUTER_API_KEY: CANARY,
  FIRECRAWL_API_KEY: "",
  NEXT_TELEMETRY_DISABLED: "1",
  COPILOTKIT_TELEMETRY_DISABLED: "true",
};

const stackB: Record<string, string> = {
  AGENT_PORT: "8211",
  AGENT_URL: "http://127.0.0.1:8211/",
  AGENT_LOG: "test-results/agent-b.log",
  NEXT_PORT: "3111",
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
  projects: [
    {
      name: "main",
      use: { baseURL: "http://127.0.0.1:3110" },
    },
    {
      name: "ssrf-default",
      use: { baseURL: "http://127.0.0.1:3111" },
    },
  ],
  webServer: [
    {
      command: "node e2e/fixtures/serve.mjs",
      url: "http://127.0.0.1:4010/offers/offre-lumen.html",
      reuseExistingServer: false,
      timeout: 120_000,
      env: { PORT: "4010" },
    },
    {
      command: "node scripts/e2e-stack.mjs",
      url: "http://127.0.0.1:3110/",
      reuseExistingServer: false,
      timeout: 120_000,
      env: stackA,
    },
    {
      command: "node scripts/e2e-stack.mjs",
      url: "http://127.0.0.1:3111/",
      reuseExistingServer: false,
      timeout: 120_000,
      env: stackB,
    },
  ],
});
