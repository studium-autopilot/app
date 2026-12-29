/** Body text at the default size (17 pt, medium): average letter width. */
const CHAR_WIDTH = 9;

/**
 * Lines a name takes in `room` pt at the text size, wrapped at spaces; a word wider than a line is hyphenated over as many lines
 * as it needs. The ≡ list's estimate of a row before it is drawn (`menuRows`).
 */
export function nameLines(name: string, room: number, scale = 1): number {
  const char = CHAR_WIDTH * scale;
  let lines = 1;
  let used = 0;
  for (const word of name.split(/\s+/).filter(Boolean)) {
    const w = word.length * char;
    const next = used === 0 ? w : used + char + w;
    if (next <= room) {
      used = next;
      continue;
    }
    const extra = Math.ceil(w / room) - 1;
    lines += (used > 0 ? 1 : 0) + extra;
    used = w - extra * room;
  }
  return lines;
}
