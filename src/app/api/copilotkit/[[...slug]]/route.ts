import { HttpAgent } from "@ag-ui/client";
import {
  CopilotRuntime,
  InMemoryAgentRunner,
  createCopilotEndpoint,
} from "@copilotkit/runtime/v2";
import { handle } from "hono/vercel";

import { getEnv } from "@/server/env";

/**
 * CopilotKit runtime, self-hosted in Next.js (architecture §4.4). It only
 * relays AG-UI runs to the local Python agent and activates the A2UI
 * middleware; no API key ever transits here (NFR2).
 */
const runtime = new CopilotRuntime({
  agents: {
    default: new HttpAgent({ url: getEnv().AGENT_URL }),
  },
  runner: new InMemoryAgentRunner(),
  // The agent builds its fixed A2UI surfaces itself with its own tools
  // (`show_cv_offer_match`, `propose_cv_change`); the generic tool is not injected.
  a2ui: { injectA2UITool: false },
});

const app = createCopilotEndpoint({ runtime, basePath: "/api/copilotkit" });

export const GET = handle(app);
export const POST = handle(app);
