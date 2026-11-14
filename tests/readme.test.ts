import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

/**
 * FR30 / CA2: the README is the operator contract. These assertions check the
 * sections and the exact commands FR30 requires, not the prose around them.
 */
const README = readFileSync(resolve(process.cwd(), "README.md"), "utf8");

function section(title: string): string {
  const lines = README.split("\n");
  const start = lines.findIndex((line) => line === `## ${title}`);
  if (start === -1) {
    throw new Error(`README.md must contain a "## ${title}" section`);
  }
  const next = lines.findIndex((line, index) => index > start && line.startsWith("## "));
  return lines.slice(start, next === -1 ? undefined : next).join("\n");
}

describe("README (FR30)", () => {
  it("documents the prerequisites: Node, uv, Python ≥ 3.12 and make", () => {
    const prerequisites = section("Prérequis");

    expect(prerequisites).toMatch(/Node\.js/);
    expect(prerequisites).toMatch(/npm/);
    expect(prerequisites).toContain("uv");
    expect(prerequisites).toMatch(/Python\s*≥\s*3\.12/);
    expect(prerequisites).toMatch(/make/);
  });

  it("documents npm install, the Crawl4AI browser and the --with-deps command", () => {
    const installation = section("Installation");

    expect(installation).toContain("npm install");
    expect(installation).toContain("Crawl4AI");
    expect(installation).toMatch(/playwright install chromium/);
    expect(installation).toMatch(/--with-deps/);
  });

  it("documents every .env variable, including a local OpenAI-compatible model", () => {
    const configuration = section("Configuration");

    for (const variable of [
      "OPENROUTER_API_KEY",
      "OPENROUTER_MODEL",
      "OPENROUTER_BASE_URL",
      "FIRECRAWL_API_KEY",
      "LLM_MODE",
      "OFFER_FETCH_ALLOW_LOCALHOST",
      "AGENT_PORT",
      "AGENT_URL",
    ]) {
      expect(configuration, `README must document ${variable}`).toContain(variable);
    }

    expect(configuration).toContain(".env");
    expect(configuration).toMatch(/modèle local compatible OpenAI/i);
  });

  it("documents the fake model and the keyless checks", () => {
    expect(README).toContain("LLM_MODE=fake");
    expect(README).toMatch(/sans clé/i);
  });

  it("documents npm run dev, make check and make check-final", () => {
    expect(section("Lancement")).toContain("npm run dev");

    const verification = section("Vérification");
    expect(verification).toContain("make check");
    expect(verification).toContain("make check-final");
  });

  it("documents the Firecrawl redirect limit (risk R6)", () => {
    expect(README).toContain("R6");
    expect(README).toMatch(/Firecrawl/);
    expect(README).toMatch(/redirections?/i);
    expect(README).toMatch(/validation SSRF/);
  });
});
