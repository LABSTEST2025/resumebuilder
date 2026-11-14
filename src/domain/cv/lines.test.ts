import { describe, expect, it } from "vitest";

import { splitLines } from "./lines";

describe("splitLines", () => {
  it("keeps non-blank trimmed lines in order", () => {
    expect(splitLines("  React  \nTypeScript\n\nPython\n")).toEqual([
      "React",
      "TypeScript",
      "Python",
    ]);
  });

  it("removes a bullet marker followed by a space", () => {
    expect(splitLines("- React\n• TypeScript\n* Python")).toEqual([
      "React",
      "TypeScript",
      "Python",
    ]);
  });

  it("does not remove a marker without a space", () => {
    expect(splitLines("*TypeScript\n- - Python")).toEqual(["*TypeScript", "- Python"]);
  });

  it("handles CRLF and lone CR line endings", () => {
    expect(splitLines("React\r\nPython\rSQL")).toEqual(["React", "Python", "SQL"]);
  });

  it("drops lines that only contain a bullet marker", () => {
    expect(splitLines("- \n• \n* ")).toEqual([]);
  });

  it("returns an empty list for blank text", () => {
    expect(splitLines("")).toEqual([]);
    expect(splitLines(" \n\t\n ")).toEqual([]);
  });
});
