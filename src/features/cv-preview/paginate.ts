/**
 * Groups indivisible blocks into A4 pages (architecture §7.8).
 *
 * - a block is never split: a block taller than the page gets its own page;
 * - a block flagged `keepWithNext` (a section title, an entry header) is never
 *   the last block of a page when the next block could follow it on the next
 *   page;
 * - when no valid break point exists (a keep-with-next chain longer than a
 *   page), the algorithm falls back to one block per page rather than looping.
 *
 * The result contains block indexes, in reading order, grouped per page.
 */
export function paginate(
  heights: readonly number[],
  keepWithNext: readonly boolean[],
  pageContentHeightPx: number,
): number[][] {
  const count = heights.length;
  if (count === 0) {
    return [];
  }

  // A non-positive page height cannot be paginated; keep the content readable
  // on a single sheet instead of producing an empty or infinite page list.
  if (!(pageContentHeightPx > 0)) {
    return [Array.from({ length: count }, (_, index) => index)];
  }

  const pages: number[][] = [];
  let start = 0;

  while (start < count) {
    let end = start + 1;
    let used = 0;

    for (let index = start; index < count; index += 1) {
      const height = Math.max(0, heights[index] ?? 0);
      if (index > start && used + height > pageContentHeightPx) {
        break;
      }
      used += height;
      // A page may only end after a block that is not tied to the next one.
      if (index === count - 1 || keepWithNext[index] !== true) {
        end = index + 1;
      }
    }

    // `end` is at least start + 1, so progress is guaranteed.
    pages.push(Array.from({ length: end - start }, (_, offset) => start + offset));
    start = end;
  }

  return pages;
}
