import { describe, expect, it } from "vitest";
import { cleanAgentText } from "./sanitize";
import { images, links, tags, wikiImages } from "./sanitizeMarkup";

const shown = (url: string) => (url.startsWith("https:") ? url : "");

/** The rules as expressions, each what its scanner must equal; too slow to run on a text of nothing but openings. */
const asExpressions = (text: string) =>
  text
    .replace(/!\[([^\]\n]*)\]\([^)\n]*\)/g, (_, alt: string) => (alt.trim() ? `[image: ${alt.trim()}]` : "[image]"))
    .replace(/!\[\[([^\]\n]+)\]\]/g, (_, name: string) => `[image: ${name.split("|")[0]}]`)
    .replace(/\[([^\]\n]+)\]\(\s*<?([^)\s>]*)>?[^)\n]*\)/g, (_, label: string, url: string) =>
      shown(url) ? `${label} (${shown(url)})` : label,
    )
    .replace(
      /<!--[\s\S]*?-->|<\/?[a-z][^>\n]*>|<\/?[a-z][a-z0-9-]*\s*\/?>|<\/?(?=[a-z][a-z0-9-]*\s+[a-z-]{2,}\s*=\s*["']|img\b|[a-z][^<>]*\ssrc\s*=)[^<>]*>/gi,
      " ",
    );
const scanned = (text: string) => tags(links(wikiImages(images(text)), shown));

/** A fixed sequence, so a failure repeats. */
function numbers(seed: number) {
  let state = seed;
  return (below: number) => (state = (state * 48_271) % 2_147_483_647) % below;
}

describe("markup taken out of text for an agent", () => {
  it("equals the expressions on any mix of their pieces", () => {
    const pieces = "![ ![[ [ [[ ] ]] ]( ( ) < </ <!-- --> > | a B img src=1 xy=1 ab='1' https://a.de/b \n \t"
      .split(" ")
      .concat(" ", "\n");
    const next = numbers(7);
    let changed = 0;
    for (let i = 0; i < 30_000; i++) {
      const text = Array.from({ length: 1 + next(14) }, () => pieces[next(pieces.length)]).join("");
      const out = scanned(text);
      if (out !== asExpressions(text)) expect(out, JSON.stringify(text)).toBe(asExpressions(text));
      if (out !== text) changed++;
    }
    expect(changed).toBeGreaterThan(2_000);
  });

  it("takes a tag that goes on past its line, and leaves a comparison that does", () => {
    expect(cleanAgentText("a<script\n>steal()</script\n> b")).toBe("a steal() b");
    expect(cleanAgentText("a <img\n src='x' onerror='y'\n> b")).toBe("a b");
    for (const tag of ["<a\nhref=x>", "<b hidden\nonclick=x()>", "<div\nclass='x'\nid=y>", "<script\nasync>"])
      expect(cleanAgentText(`a ${tag} b`), tag).toBe("a b");
    const slides = [
      "Für n <b\nund c > d gilt x <max\nund y > 3",
      "Für n <b\nund xy=3 > 2",
      "WHERE n <max\nAND name='Test' AND m > 3",
    ];
    for (const slide of slides) expect(cleanAgentText(slide)).toBe(slide);
  });

  it("takes a card of nothing but openings, or a table of contents of dots, in a moment", () => {
    // 4,000 characters of the first took 7 seconds before; the bound is wide, so a busy computer passes too.
    const pieces = ["[a](", "[[a](", "![", "![[", "<!--", "<a", "[", "…", ".", " \t", "a", "a.", "a-", "[1:", "<ab\n"];
    const pages = ["https://a.", "https://uni-tuebingen.de/[1:", "https://uni-tuebingen.de/[::1]", "?https://"];
    const attributes = ["<b\nab = ", "\n on"];
    const texts = [...pieces, ...pages, ...attributes].flatMap((piece) => {
      const long = piece.repeat(32_000 / piece.length);
      return [`<${long}/x`, `${long}!://`, long];
    });
    for (const text of texts) {
      const from = performance.now();
      cleanAgentText(text);
      expect(performance.now() - from, text.slice(0, 8)).toBeLessThan(500);
    }
  });
});
