/** Splits a textarea value into rendered lines (bullets or skills). */
export function splitLines(text: string): string[] {
  const lines: string[] = [];

  for (const rawLine of text.split(/\r\n|\r|\n/)) {
    const line = rawLine.trim();
    if (line.length === 0) {
      continue;
    }

    const marker = line.charAt(0);
    const isBulletMarker = marker === "-" || marker === "•" || marker === "*";
    const markerIsFollowedBySpace =
      line.length === 1 || /\s/.test(line.charAt(1));

    const content =
      isBulletMarker && markerIsFollowedBySpace ? line.slice(1).trim() : line;

    if (content.length > 0) {
      lines.push(content);
    }
  }

  return lines;
}
