// Ports of the e2e stacks (architecture §8 « Piles e2e »), shared by playwright.config.ts and the specs.
//
// Several checkouts (factory worktrees, a developer checkout) may run `make check-final` at the same
// time: each one must use its own ports. They are chosen in this order:
// 1. E2E_PORT_OFFSET set (integer 0..999): the base ports (fixtures 4010, stack A: agent 8210 /
//    Next 3110, stack B: agent 8211 / Next 3111) shifted by it; E2E_PORT_OFFSET=0 gives the base ports.
// 2. FACTORY_PORT_BASE set (the software factory reserves a range of FACTORY_PORT_SPAN ports per
//    concurrent worktree): the five ports are taken at the start of that range.
// 3. Otherwise (outside the factory): the base ports shifted by an offset derived from the checkout
//    directory (stable, multiple of 10 in 0..390), written back to E2E_PORT_OFFSET so Playwright
//    workers and the stack scripts agree.
import { createHash } from "node:crypto";
import { resolve } from "node:path";

type Env = Readonly<Record<string, string | undefined>>;

export interface E2ePorts {
  readonly fixtures: number;
  readonly agentA: number;
  readonly nextA: number;
  readonly agentB: number;
  readonly nextB: number;
}

const BASE: E2ePorts = { fixtures: 4010, agentA: 8210, nextA: 3110, agentB: 8211, nextB: 3111 };
const MAX_OFFSET = 999;
const PORTS_NEEDED = 5;

function offsetFromDirectory(dir: string): number {
  const digest = createHash("sha256").update(resolve(dir)).digest();
  return (digest.readUInt16BE(0) % 40) * 10;
}

function shifted(offset: number): E2ePorts {
  return {
    fixtures: BASE.fixtures + offset,
    agentA: BASE.agentA + offset,
    nextA: BASE.nextA + offset,
    agentB: BASE.agentB + offset,
    nextB: BASE.nextB + offset,
  };
}

function integer(name: string, raw: string, min: number, max: number): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} doit être un entier entre ${min} et ${max} (reçu : ${raw})`);
  }
  return value;
}

export function resolvePorts(env: Env = process.env, cwd: string = process.cwd()): E2ePorts {
  if (env.E2E_PORT_OFFSET !== undefined && env.E2E_PORT_OFFSET !== "") {
    return shifted(integer("E2E_PORT_OFFSET", env.E2E_PORT_OFFSET, 0, MAX_OFFSET));
  }
  if (env.FACTORY_PORT_BASE !== undefined && env.FACTORY_PORT_BASE !== "") {
    const base = integer("FACTORY_PORT_BASE", env.FACTORY_PORT_BASE, 1024, 65535 - PORTS_NEEDED);
    if (env.FACTORY_PORT_SPAN !== undefined && env.FACTORY_PORT_SPAN !== "") {
      integer("FACTORY_PORT_SPAN", env.FACTORY_PORT_SPAN, PORTS_NEEDED, 65535);
    }
    return { fixtures: base, agentA: base + 1, nextA: base + 2, agentB: base + 3, nextB: base + 4 };
  }
  return shifted(offsetFromDirectory(cwd));
}

export const ports = resolvePorts();
if (!process.env.E2E_PORT_OFFSET && !process.env.FACTORY_PORT_BASE) {
  process.env.E2E_PORT_OFFSET = String(ports.fixtures - BASE.fixtures);
}

export const urls = {
  fixtures: `http://127.0.0.1:${ports.fixtures}`,
  agentA: `http://127.0.0.1:${ports.agentA}`,
  nextA: `http://127.0.0.1:${ports.nextA}`,
  agentB: `http://127.0.0.1:${ports.agentB}`,
  nextB: `http://127.0.0.1:${ports.nextB}`,
} as const;
