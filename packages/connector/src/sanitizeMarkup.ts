/**
 * The rules of `sanitize.ts` for what opens with a bracket or `<`: images, wiki images, links, comments and tags. A regular
 * expression for one looks for the end again from every opening, and a lecture page may be nothing but openings: 4,000
 * characters of `[a](` took it seconds. Here each end is looked for once, so a text costs its length whatever it repeats.
 */

/** Where the next character of `ends` stands at or after `from` (the text's length: nowhere). Asked with rising `from`. */
function seeker(text: string, ends: RegExp): (from: number) => number {
  let next = -1;
  return (from) => {
    if (next >= from) return next;
    ends.lastIndex = from;
    next = ends.exec(text)?.index ?? text.length;
    return next;
  };
}

/** A piece of markup that ends before `end`, and what stands in its place. */
type Found = { end: number; put: string } | null;

/** Every piece `read` finds at an `opening`, left to right, replaced; one inside another goes with it. */
function replaceAt(text: string, opening: string, read: (at: number) => Found): string {
  let out = "";
  let done = 0;
  for (let at = text.indexOf(opening); at >= 0;) {
    const found = read(at);
    if (found !== null) {
      out += text.slice(done, at) + found.put;
      done = found.end;
    }
    at = text.indexOf(opening, found?.end ?? at + 1);
  }
  return done === 0 ? text : out + text.slice(done);
}

/** `![alt](address)` as a mark. */
export function images(text: string): string {
  const label = seeker(text, /[\]\n]/g);
  const close = seeker(text, /[)\n]/g);
  return replaceAt(text, "![", (at) => {
    const bracket = label(at + 2);
    if (!text.startsWith("](", bracket)) return null;
    const end = close(bracket + 2);
    const alt = text.slice(at + 2, bracket).trim();
    return text[end] === ")" ? { end: end + 1, put: alt ? `[image: ${alt}]` : "[image]" } : null;
  });
}

/** `![[name|size]]` as a mark. */
export function wikiImages(text: string): string {
  const label = seeker(text, /[\]\n]/g);
  return replaceAt(text, "![[", (at) => {
    const bracket = label(at + 3);
    if (bracket === at + 3 || !text.startsWith("]]", bracket)) return null;
    return { end: bracket + 2, put: `[image: ${text.slice(at + 3, bracket).split("|")[0]}]` };
  });
}

/** `[label](address "title")` as its label, with what `address` leaves of the address. */
export function links(text: string, address: (url: string) => string): string {
  const label = seeker(text, /[\]\n]/g);
  const start = seeker(text, /\S/g);
  const close = seeker(text, /[)\n]/g);
  return replaceAt(text, "[", (at) => {
    const bracket = label(at + 1);
    if (bracket === at + 1 || !text.startsWith("](", bracket)) return null;
    const from = start(bracket + 2);
    const end = close(from);
    if (text[end] !== ")") return null;
    const url = /^<?([^\s>]*)/.exec(text.slice(from, end))?.[1] ?? "";
    const kept = address(url);
    const name = text.slice(at + 1, bracket);
    return { end: end + 1, put: kept ? `${name} (${kept})` : name };
  });
}

/**
 * What stands in a tag that goes on past its line: its name alone or with a quoted value right after it, a name no formula has, or
 * an attribute that loads or runs something. "n <b", then "und xy=3" and a ">" on the next line, is a comparison.
 */
const TAG_OVER_LINES =
  /^[a-z][a-z0-9-]*(?:\s*\/?$|\s+[a-z-]{2,}\s*=\s*["'])|^(?:script|iframe|embed|img|svg)\b|\s(?:on[a-z]{3,}|src|href|style)\s*=/i;

/** Comments and tags as a space. A tag starts with a letter: "0 < q < 1 and a > b" on a slide stays. */
export function tags(text: string): string {
  const comment = seeker(text, /-->/g);
  const close = seeker(text, /[>\n]/g);
  const bracket = seeker(text, /[<>]/g);
  return replaceAt(text, "<", (at) => {
    if (text.startsWith("<!--", at)) {
      const end = comment(at + 4);
      return end < text.length ? { end: end + 3, put: " " } : null;
    }
    const name = at + (text[at + 1] === "/" ? 2 : 1);
    if (!/^[A-Za-z]/.test(text.charAt(name))) return null;
    let end = close(name + 1);
    if (text[end] === "\n") {
      end = bracket(name + 1);
      if (!TAG_OVER_LINES.test(text.slice(name, end))) return null;
    }
    return text[end] === ">" ? { end: end + 1, put: " " } : null;
  });
}
