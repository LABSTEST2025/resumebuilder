#!/usr/bin/env node
// Launch one e2e stack: the Python agent and the Next.js production server.
// The agent log is copied to test-results/agent-<name>.log, as required by
// privacy.spec.ts (the canary must never appear in it).
import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const root = process.cwd();
const nextPort = process.env.NEXT_PORT ?? "3000";
const agentLog = process.env.AGENT_LOG ?? "test-results/agent.log";
const logPath = resolve(root, agentLog);
mkdirSync(dirname(logPath), { recursive: true });

const logStream = createWriteStream(logPath, { flags: "a" });

const agent = spawn("uv", ["run", "--frozen", "python", "main.py"], {
  cwd: resolve(root, "agent"),
  env: process.env,
  stdio: ["ignore", "pipe", "pipe"],
});

agent.stdout.on("data", (chunk) => {
  process.stdout.write(chunk);
  logStream.write(chunk);
});

agent.stderr.on("data", (chunk) => {
  process.stderr.write(chunk);
  logStream.write(chunk);
});

// The Next.js server never needs the model or crawler keys (only the agent reads them, architecture
// §7.1): it gets a copy of the environment without them, so the e2e canary cannot leak through Next.
const AGENT_ONLY_SECRETS = new Set(["OPENROUTER_API_KEY", "FIRECRAWL_API_KEY"]);
const nextEnv = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => !AGENT_ONLY_SECRETS.has(name)),
);

const next = spawn("node_modules/.bin/next", ["start", "-H", "127.0.0.1", "-p", nextPort], {
  cwd: root,
  env: nextEnv,
  stdio: ["ignore", "inherit", "inherit"],
});

const stop = (code) => {
  agent.kill("SIGTERM");
  next.kill("SIGTERM");
  logStream.end();
  process.exitCode = code;
};

agent.on("exit", (code) => stop(code ?? 1));
next.on("exit", (code) => stop(code ?? 1));
process.on("SIGTERM", () => stop(0));
process.on("SIGINT", () => stop(0));
