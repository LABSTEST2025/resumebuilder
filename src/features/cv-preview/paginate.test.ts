import { describe, expect, it } from "vitest";

import { paginate } from "./paginate";

describe("paginate", () => {
  it("groups blocks that fit on one page and starts a new page for the overflow", () => {
    expect(paginate([10, 10, 10], [false, false, false], 25)).toEqual([
      [0, 1],
      [2],
    ]);
  });

  it("keeps a keep-with-next heading with the block that follows it", () => {
    expect(paginate([10, 10, 10], [false, true, false], 25)).toEqual([[0], [1, 2]]);
  });

  it("keeps a run of keep-with-next blocks together", () => {
    expect(paginate([10, 10, 10, 10], [false, true, true, false], 35)).toEqual([
      [0],
      [1, 2, 3],
    ]);
  });

  it("never splits a block taller than the page", () => {
    expect(paginate([80, 10, 10], [false, false, false], 25)).toEqual([[0], [1, 2]]);
  });

  it("returns one page for empty content and keeps everything when height is unknown", () => {
    expect(paginate([], [], 100)).toEqual([]);
    expect(paginate([10, 10], [false, false], 0)).toEqual([[0, 1]]);
  });

  it("does not produce an empty page when a keep-with-next chain does not fit", () => {
    const pages = paginate([10, 10, 10], [true, true, true], 25);

    expect(pages.flat()).toEqual([0, 1, 2]);
    expect(pages.every((page) => page.length > 0)).toBe(true);
  });
});
