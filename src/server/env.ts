import "server-only";

/** Local agent URL used when `AGENT_URL` is absent or blank (architecture §7.1). */
export const DEFAULT_AGENT_URL = "http://127.0.0.1:8123/";

/**
 * Environment variables the Next.js server is allowed to read (FR29).
 * Secrets are read by the Python agent only: no key ever lives here (NFR2).
 */
export interface ServerEnv {
  /** Base URL of the local agent, used for offer analysis and the CopilotKit runtime. */
  readonly AGENT_URL: string;
}

/**
 * Pure environment parser: callers pass a plain object, so it can be tested
 * without mutating the process environment.
 */
export function parseEnv(source: Record<string, string | undefined>): ServerEnv {
  const agentUrl = source.AGENT_URL?.trim();
  return {
    AGENT_URL: agentUrl === undefined || agentUrl === "" ? DEFAULT_AGENT_URL : agentUrl,
  };
}

let cachedEnv: ServerEnv | undefined;

/**
 * Memoized server environment. This module is the only place allowed to read
 * `process.env` in the Next.js application (enforced by ESLint and NFR2).
 */
export function getEnv(): ServerEnv {
  cachedEnv ??= parseEnv(process.env);
  return cachedEnv;
}