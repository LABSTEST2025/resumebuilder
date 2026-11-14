// Ports of the e2e stacks (architecture §8 « Piles e2e »), shared by playwright.config.ts and the specs.
//
// Base ports: fixtures 4010, stack A (agent 8210, Next 3110), stack B (agent 8211, Next 3111).
// They are shifted by E2E_PORT_OFFSET so that several checkouts (factory worktrees, a developer
// checkout) can run `make check-final` at the same time without fighting over the same ports.
// - E2E_PORT_OFFSET set (integer 0..999): used as is; E2E_PORT_OFFSET=0 gives the base ports.
// - unset: derived from the checkout directory (stable for a given directory, multiple of 10 in
//   0..390), then written back to process.env so Playwright workers and the stack scripts agree.
import { createHash } from "node:crypto";
import { resolve } from "node:path";

const MAX_OFFSET = 999;

function offsetFromDirectory(dir: string): number {
  const digest = createHash("sha256").update(resolve(dir)).digest();
  return (digest.readUInt16BE(0) % 40) * 10;
}

export function portOffset(env: Readonly<Record<string, string | undefined>> = process.env, cwd: string = process.cwd()): number {
  const raw = env.E2E_PORT_OFFSET;
  if (raw === undefined || raw === "") {
    return offsetFromDirectory(cwd);
  }
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 0 || value > MAX_OFFSET) {
    throw new Error(`E2E_PORT_OFFSET doit être un entier entre 0 et ${MAX_OFFSET} (reçu : ${raw})`);
  }
  return value;
}

const offset = portOffset();
process.env.E2E_PORT_OFFSET = String(offset);

export const ports = {
  fixtures: 4010 + offset,
  agentA: 8210 + offset,
  nextA: 3110 + offset,
  agentB: 8211 + offset,
  nextB: 3111 + offset,
} as const;

export const urls = {
  fixtures: `http://127.0.0.1:${ports.fixtures}`,
  agentA: `http://127.0.0.1:${ports.agentA}`,
  nextA: `http://127.0.0.1:${ports.nextA}`,
  agentB: `http://127.0.0.1:${ports.agentB}`,
  nextB: `http://127.0.0.1:${ports.nextB}`,
} as const;
