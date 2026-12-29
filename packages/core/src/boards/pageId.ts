/** A page's own id, from the one its assistant asked for: readable in a link, and no other device's. An id has at most 32 characters. */
const ASKED = 26;
const DRAWN = /^[0-9a-z]{5}$/;

/** `drawn`: five random base-36 characters. */
export const pageId = (asked: string, drawn: string): string => `${asked.slice(0, ASKED)}-${drawn}`;

/** Whether the page `id` may be the one an assistant asked for as `asked`. */
export function isPageOf(id: string, asked: string): boolean {
  const stem = `${asked.slice(0, ASKED)}-`;
  return id.startsWith(stem) && DRAWN.test(id.slice(stem.length));
}
