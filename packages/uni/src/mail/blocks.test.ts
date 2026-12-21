import { describe, expect, it } from "vitest";
import { htmlToBlocks } from "./htmlBlocks";
import { plainToBlocks } from "./plainBlocks";
import { linkify, safeHref } from "./spans";
import type { MailBlock } from "./types";

const LIMITS = { maxChars: 200_000, maxBlocks: 5_000 };
const FIXED = { flowed: false, delSp: false };
const html = (source: string) => htmlToBlocks(source, LIMITS);
const texts = (blocks: readonly MailBlock[]) =>
  blocks.map((b) => (b.kind === "rule" ? "---" : b.spans.map((s) => s.text).join("")));

describe("mail content blocks", () => {
  it("linkifies safe schemes only and blocks javascript:/data: hrefs", () => {
    expect(linkify("Siehe https://example.org/a_(b). Mail erika@example.org")).toEqual([
      { text: "Siehe " },
      { text: "https://example.org/a_(b)", href: "https://example.org/a_(b)" },
      { text: ". Mail " },
      { text: "erika@example.org", href: "mailto:erika@example.org" },
    ]);
    expect(
      ["HTTPS://example.org", "mailto:a@example.org", "javascript:alert(1)", "data:text/html,x", "/relative"].map(
        safeHref,
      ),
    ).toEqual(["HTTPS://example.org", "mailto:a@example.org", null, null, null]);
  });

  it("turns plain text (including quotes and format=flowed) into bounded blocks", () => {
    const body = "Hallo,\r\n\r\n> Zitat 1\r\n>> Zitat 2\r\n";
    expect(plainToBlocks(body, FIXED, LIMITS).blocks).toEqual([
      { kind: "paragraph", spans: [{ text: "Hallo," }] },
      { kind: "quote", spans: [{ text: "Zitat 1" }], depth: 1 },
      { kind: "quote", spans: [{ text: "Zitat 2" }], depth: 2 },
    ]);
    expect(
      texts(plainToBlocks("Ein Satz, der \r\numgebrochen wurde.\r\n", { flowed: true, delSp: false }, LIMITS).blocks),
    ).toEqual(["Ein Satz, der umgebrochen wurde."]);
    expect(plainToBlocks("x\n\n".repeat(100), FIXED, { maxChars: 1000, maxBlocks: 10 }).truncated).toBe(true);
  });

  it("strips scripts/styles/hidden/frames/pixels, keeps formatting/quotes/lists/tables, and bounds hostile HTML", () => {
    const hidden = html(`<html><head><style>p{color:red}</style><script>alert(1)</script></head><body>
      <div style="display:none">weg</div><span hidden>weg</span><iframe src="https://x.example"></iframe>
      <p>Sichtbar <img src="https://track.example/p.gif" width="1" height="1" alt="px"></p></body></html>`);
    expect(texts(hidden.blocks)).toEqual(["Sichtbar"]);

    const formatted = html(
      '<p><b>Klausur</b> <a href="https://example.org">Link</a> <a href="javascript:alert(1)">weg</a></p><blockquote>Zitat</blockquote>',
    );
    expect(formatted.blocks).toEqual([
      {
        kind: "paragraph",
        spans: [
          { text: "Klausur", bold: true },
          { text: " " },
          { text: "Link", href: "https://example.org" },
          { text: " weg" },
        ],
      },
      { kind: "quote", spans: [{ text: "Zitat" }], depth: 1 },
    ]);

    expect(texts(html("<div>".repeat(50_000) + "tief" + "</div>".repeat(50_000)).blocks)).toEqual(["tief"]);
    expect(html("<p>Absatz</p>".repeat(6_000)).truncated).toBe(true);
  });
});
