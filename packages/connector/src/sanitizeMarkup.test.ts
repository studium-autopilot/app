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
    .replace(/<!--[\s\S]*?-->|<\/?[A-Za-z][^>\n]*>/g, " ");
const scanned = (text: string) => tags(links(wikiImages(images(text)), shown));

/** A fixed sequence, so a failure repeats. */
function numbers(seed: number) {
  let state = seed;
  return (below: number) => (state = (state * 48_271) % 2_147_483_647) % below;
}

describe("markup taken out of text for an agent", () => {
  it("equals the expressions on any mix of their pieces", () => {
    const pieces = "![ ![[ [ [[ ] ]] ]( ( ) < </ <!-- --> > | a B https://a.de/b \n \t".split(" ").concat(" ", "\n");
    const next = numbers(7);
    let changed = 0;
    for (let i = 0; i < 20_000; i++) {
      const text = Array.from({ length: 1 + next(14) }, () => pieces[next(pieces.length)]).join("");
      const out = scanned(text);
      if (out !== asExpressions(text)) expect(out, JSON.stringify(text)).toBe(asExpressions(text));
      if (out !== text) changed++;
    }
    expect(changed).toBeGreaterThan(2_000);
  });

  it("takes a card of nothing but openings, or a table of contents of dots, in a moment", () => {
    // 4,000 characters of the first took 7 seconds before; the bound is wide, so a busy computer passes too.
    const texts = ["[a](", "[[a](", "![", "![[", "<!--", "<a", "[", "…", ".", " \t"].map(
      (piece) => `<${piece.repeat(32_000 / piece.length)}/x`,
    );
    for (const text of texts) {
      const from = performance.now();
      cleanAgentText(text);
      expect(performance.now() - from, text.slice(0, 8)).toBeLessThan(1_500);
    }
  });
});
