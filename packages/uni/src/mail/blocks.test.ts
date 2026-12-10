import { describe, expect, it } from "vitest";
// Core's test helper by path: test-only, so neither package's public API carries it.
import { threadCpu } from "../../../core/src/testing/threadCpu";
import { htmlToBlocks } from "./htmlBlocks";
import { plainToBlocks } from "./plainBlocks";
import { linkify, safeHref } from "./spans";
import type { MailBlock } from "./types";

const LIMITS = { maxChars: 200_000, maxBlocks: 5_000 };
const FIXED = { flowed: false, delSp: false };
const html = (source: string) => htmlToBlocks(source, LIMITS);
const texts = (blocks: readonly MailBlock[]) => blocks.map((block) => (block.kind === "rule" ? "---" : block.spans.map((span) => span.text).join("")));

describe("links in text", () => {
  it("finds http, https, mailto and bare addresses, without trailing punctuation", () => {
    expect(linkify("Siehe https://example.org/a_(b). Fragen an erika@example.org, oder <mailto:max@example.com>!")).toEqual([
      { text: "Siehe " },
      { text: "https://example.org/a_(b)", href: "https://example.org/a_(b)" },
      { text: ". Fragen an " },
      { text: "erika@example.org", href: "mailto:erika@example.org" },
      { text: ", oder <" },
      { text: "mailto:max@example.com", href: "mailto:max@example.com" },
      { text: ">!" },
    ]);
  });

  it("keeps the style on every piece", () => {
    expect(linkify("lies http://example.org", { bold: true })).toEqual([
      { text: "lies ", bold: true },
      { text: "http://example.org", bold: true, href: "http://example.org" },
    ]);
  });

  it("accepts only http, https and mailto as hrefs", () => {
    expect(["HTTPS://example.org", " mailto:a@example.org ", "javascript:alert(1)", "data:text/html,x", "/relative", "http://", "tel:123"]
      .map(safeHref)).toEqual(["HTTPS://example.org", "mailto:a@example.org", null, null, null, null, null]);
  });

  it("stays fast on a huge word and on many almost-addresses", () => {
    const { ms } = threadCpu(() => linkify(`${"a".repeat(300_000)} ${"x@y.".repeat(50_000)}`));
    expect(ms).toBeLessThan(1000);
  });
});

describe("plain text to blocks", () => {
  it("makes paragraphs at blank lines, quotes with depth, keeps line breaks and the signature", () => {
    const body = "Hallo Erika,\r\n\r\nanbei das Blatt.\r\nViele Grüße\r\n\r\n> Kannst du mir\r\n> das Blatt schicken?\r\n>> Original\r\n\r\n-- \r\nMax Muster\r\n";
    const result = plainToBlocks(body, FIXED, LIMITS);
    expect(result.blocks).toEqual([
      { kind: "paragraph", spans: [{ text: "Hallo Erika," }] },
      { kind: "paragraph", spans: [{ text: "anbei das Blatt.\nViele Grüße" }] },
      { kind: "quote", spans: [{ text: "Kannst du mir\ndas Blatt schicken?" }], depth: 1 },
      { kind: "quote", spans: [{ text: "Original" }], depth: 2 },
      { kind: "paragraph", spans: [{ text: "-- \nMax Muster" }] },
    ]);
    expect(result.text).toBe("Hallo Erika,\n\nanbei das Blatt.\nViele Grüße\n\n> Kannst du mir\n> das Blatt schicken?\n>> Original\n\n-- \nMax Muster");
    expect(result.truncated).toBe(false);
  });

  it("joins the soft breaks of format=flowed, with and without DelSp", () => {
    const flowed = "Ein langer Satz, der \r\numgebrochen wurde.\r\n> zitiert \r\n> weiter\r\n";
    expect(texts(plainToBlocks(flowed, { flowed: true, delSp: false }, LIMITS).blocks)).toEqual(["Ein langer Satz, der umgebrochen wurde.", "zitiert weiter"]);
    expect(texts(plainToBlocks("Wort\r\nteil \r\nfolgt", { flowed: true, delSp: true }, LIMITS).blocks)).toEqual(["Wort\nteilfolgt"]);
  });

  it("drops invisible characters and empty blocks, and cuts at the limits", () => {
    expect(texts(plainToBlocks("​\n\n  \n\na‮b", FIXED, LIMITS).blocks)).toEqual(["ab"]);
    const cut = plainToBlocks("x\n\n".repeat(100), FIXED, { maxChars: 1000, maxBlocks: 10 });
    expect([cut.blocks.length, cut.truncated]).toEqual([10, true]);
    expect(plainToBlocks("y".repeat(50), FIXED, { maxChars: 20, maxBlocks: 10 }).truncated).toBe(true);
  });
});

describe("HTML to blocks", () => {
  it("drops head, scripts, styles, form controls, frames, hidden elements and tracking pixels", () => {
    const result = html(`<html><head><title>Titel</title><style>p{color:red}</style><script>alert(1)</script></head><body>
      <div style="display:none;max-height:0">Vorschautext</div><span hidden>versteckt</span>
      <p style="visibility: hidden">auch weg</p>
      <p>Sichtbar <img src="https://track.example.org/p.gif" width="1" height="1" alt="pixel"><img src="x.png" alt=""></p>
      <form><input value="Wert"><button>Senden</button><select><option>Wahl</option></select><textarea>Text</textarea>Label</form>
      <iframe src="https://example.org"></iframe><img src="logo.png" alt="Logo der Fakultät">
    </body></html>`);
    expect(texts(result.blocks)).toEqual(["Sichtbar", "Label", "Logo der Fakultät"]);
  });

  it("keeps bold, italic and safe links; other links become text", () => {
    const result = html('<p>Die <b>Klausur</b> ist <i>am <strong>Montag</strong></i>. <a href="https://example.org/anmeldung">Anmeldung hier</a>, ' +
      '<a href="javascript:alert(1)">nicht klicken</a>, <a href="MAILTO:erika@example.org">Erika</a></p>');
    expect(result.blocks).toEqual([{
      kind: "paragraph",
      spans: [
        { text: "Die " }, { text: "Klausur", bold: true }, { text: " ist " }, { text: "am ", italic: true },
        { text: "Montag", bold: true, italic: true }, { text: ". " },
        { text: "Anmeldung hier", href: "https://example.org/anmeldung" }, { text: ", nicht klicken, " },
        { text: "Erika", href: "MAILTO:erika@example.org" },
      ],
    }]);
    expect(result.text).toBe("Die Klausur ist am Montag. Anmeldung hier <https://example.org/anmeldung>, nicht klicken, Erika <erika@example.org>");
  });

  it("keeps a link one span across inline markup and links bare URLs in text", () => {
    expect(html('<p><a href="https://example.org">Zur <span>Seite</span></a> oder https://example.com/x.</p>').blocks).toEqual([{
      kind: "paragraph",
      spans: [{ text: "Zur Seite", href: "https://example.org" }, { text: " oder " }, { text: "https://example.com/x", href: "https://example.com/x" }, { text: "." }],
    }]);
  });

  it("reads nested lists with depth and numbers, also continued items and <ol start>", () => {
    const result = html("<ul><li>Eins<ul><li>Eins a</li><li>Eins b</li></ul></li><li>Zwei</li></ul><ol start=\"3\"><li><p>Drei</p></li><li>Vier</li></ol>");
    expect(result.blocks.map((block) => (block.kind === "item" ? [block.depth, block.ordinal, texts([block])[0]] : block.kind))).toEqual([
      [1, null, "Eins"], [2, null, "Eins a"], [2, null, "Eins b"], [1, null, "Zwei"], [1, 3, "Drei"], [1, 4, "Vier"],
    ]);
    expect(result.text).toBe("- Eins\n  - Eins a\n  - Eins b\n- Zwei\n3. Drei\n4. Vier");
  });

  it("reads blockquotes as quotes with depth, the Gmail way", () => {
    const result = html('<div dir="ltr">Danke!</div><div class="gmail_quote"><div class="gmail_attr">Am Montag schrieb Erika:<br></div>' +
      '<blockquote class="gmail_quote">Frage<br><br>Zweiter Absatz<blockquote>Ältere Mail</blockquote><ul><li>Punkt</li></ul></blockquote></div>');
    expect(result.blocks).toEqual([
      { kind: "paragraph", spans: [{ text: "Danke!" }] },
      { kind: "paragraph", spans: [{ text: "Am Montag schrieb Erika:" }] },
      { kind: "quote", spans: [{ text: "Frage" }], depth: 1 },
      { kind: "quote", spans: [{ text: "Zweiter Absatz" }], depth: 1 },
      { kind: "quote", spans: [{ text: "Ältere Mail" }], depth: 2 },
      { kind: "quote", spans: [{ text: "• " }, { text: "Punkt" }], depth: 1 },
    ]);
    expect(result.text).toContain("> Frage\n\n> Zweiter Absatz\n\n>> Ältere Mail");
  });

  it("joins the cells of a row, flattens layout tables and drops spacer cells", () => {
    const result = html(`<table><tr><th>Termin</th><th>Raum</th><td>&nbsp;</td></tr><tr><td>Mo 10 Uhr</td><td><b>HS 1</b></td><td></td></tr></table>
      <table width="600"><tr><td><table><tr><td><h1>Newsletter</h1><p>Erster Absatz</p></td></tr></table></td></tr>
      <tr><td width="20"></td><td><p>Zweiter</p><p>Dritter</p></td></tr></table>`);
    expect(result.blocks).toEqual([
      { kind: "paragraph", spans: [{ text: "Termin · Raum" }] },
      { kind: "paragraph", spans: [{ text: "Mo 10 Uhr · " }, { text: "HS 1", bold: true }] },
      { kind: "heading", spans: [{ text: "Newsletter" }] },
      { kind: "paragraph", spans: [{ text: "Erster Absatz" }] },
      { kind: "paragraph", spans: [{ text: "Zweiter" }] },
      { kind: "paragraph", spans: [{ text: "Dritter" }] },
    ]);
  });

  it("keeps line breaks, rules and preformatted text, collapses the rest of the whitespace", () => {
    const result = html("<p>Zeile 1<br>  Zeile 2&nbsp;&nbsp; mit   Abstand</p><hr><pre>  code\n  eingerückt</pre>Text am Ende");
    expect(result.blocks).toEqual([
      { kind: "paragraph", spans: [{ text: "Zeile 1\nZeile 2 mit Abstand" }] },
      { kind: "rule" },
      { kind: "paragraph", spans: [{ text: "code\n  eingerückt" }] },
      { kind: "paragraph", spans: [{ text: "Text am Ende" }] },
    ]);
  });

  it("survives a mail that never closes its head or its tags", () => {
    expect(texts(html("<html><head><meta charset=utf-8><body><p>Inhalt<div><div><b>fett").blocks)).toEqual(["Inhalt", "fett"]);
  });

  it("stays linear and bounded on hostile input", () => {
    const deep = "<div>".repeat(100_000) + "tief" + "</div>".repeat(100_000);
    expect(texts(html(deep).blocks)).toEqual(["tief"]);
    const many = html("<p>Absatz</p>".repeat(20_000));
    expect([many.blocks.length, many.truncated]).toEqual([5_000, true]);
    const long = htmlToBlocks(`<p>${"wort ".repeat(100_000)}</p>`, { maxChars: 1_000, maxBlocks: 10 });
    expect(long.truncated).toBe(true);
    expect(long.text.length).toBeLessThan(1_100);
  });
});
