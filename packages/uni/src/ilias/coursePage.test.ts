import { describe, expect, it } from "vitest";
import contentPage from "../../fixtures/ilias-pages/content-page.html?raw";
import coursePage from "../../fixtures/ilias-pages/course-page.html?raw";
import course from "../../fixtures/ilias-pages/course.html?raw";
import { byId } from "../html/query";
import { parseHtml } from "../html/tree";
import { readCoursePage, type PageBlock } from "./coursePage";
import { readContainer } from "./listing";
import { pageLinks, type LinkTarget } from "./pageLinks";

const I = "https://ovidius.uni-tuebingen.de";
const PAGE_URL = `${I}/goto.php/crs/2000300`;

function blocks(html: string): PageBlock[] {
  const center = byId(parseHtml(html), "il_center_col");
  if (!center) throw new Error("no centre column");
  return readCoursePage(center, PAGE_URL);
}

const web = (url: string): LinkTarget => ({ kind: "web", url });
const at = (start: number, end: number, target: LinkTarget, line = 0) => ({ line, start, end, target });

const page = (body: string) => blocks(`<div id="il_center_col">${body}</div>`);
const paragraph = (text: string) => `<p class="ilc_Paragraph ilc_text_block_Standard">${text}</p>`;

describe("readCoursePage", () => {
  it("reads the week plan, lists and boxes of a course page in page order", () => {
    expect(blocks(coursePage)).toEqual([
      { kind: "heading", level: 1, lines: ["Willkommen im Kurs"] },
      { kind: "paragraph", lines: ["Vorlesung montags 10 - 12 Uhr im Hörsaal 99 (Beispielbau)."] },
      {
        kind: "paragraph", lines: ["Aufzeichnungen bei TIMMS.", "Fragen bitte ins Forum."],
        links: [at(19, 24, web("https://timms.example.org/list?id=1"))],
      },
      {
        kind: "table", rows: [
          [["Woche"], ["Datum"], ["Thema"], ["Video"]],
          [["1"], ["12.10.2026"], ["Einführung"], ["Aufzeichnung 1"]],
          [["2"], ["19.10.2026"], ["Angebot", "und Nachfrage"], ["Teil 1 / Teil 2"]],
          [[], ["13.11.2026 17:00 - 18:00"], ["Zwischentest 1", null], [null]],
          [["Februar 2027"], [], ["Klausur"]],
        ],
        links: [
          [[], [], [], []],
          [[], [], [], [at(0, 14, web("https://timms.example.org/tp/1"))]],
          [[], [], [], [at(0, 6, web("https://timms.example.org/tp/2")), at(9, 15, web("https://timms.example.org/tp/3"))]],
          // The test's link stays: its text stands before the password, which the cell loses with the line after it.
          [[], [], [at(0, 14, { kind: "ilias", url: `${I}/goto.php/tst/2000390`, refId: "2000390" })], []],
          [[], [], []],
        ],
      },
      { kind: "paragraph", lines: ["Tests"] },
      {
        kind: "table", rows: [
          [["Test"], ["Termin"], [null]],
          [["Zwischentest 1"], ["13.11.2026"], [null]],
          [["Zwischentest 2"], ["11.12.2026"], []],
        ],
      },
      { kind: "list", items: [["Übungsblätter im Ordner Übungen"], ["Tutorien in Präsenz"], ["Anmeldung ab 15.10."]] },
      { kind: "box", blocks: [{ kind: "paragraph", lines: ["Raumänderung: Das Tutorium ist ab sofort in Hörsaal 23."] }] },
      { kind: "box", blocks: [{ kind: "heading", level: 2, lines: ["Zum Lehrbuch"], links: [at(0, 12, web("https://lehrbuch.example.org/"))] }] },
      // The Zoom link carries its passcode: the text is cut at it and the link has no target.
      { kind: "paragraph", lines: ["Sprechstunde per Zoom:", "https://zoom.example.org/j/12345678901?", null] },
      { kind: "paragraph", lines: ["Meeting-ID: 123 4567 8901"] },
      { kind: "paragraph", lines: [null] },
      {
        kind: "paragraph", lines: ["Evaluation: zur Umfrage, Fragen an das Tutorium, Blätter im Ordner Übungen."],
        links: [
          at(12, 23, web("https://evaluation.example.org/umfrage/4711")),
          at(35, 47, { kind: "mail", address: "tutorium@example.org" }),
          at(67, 74, { kind: "ilias", url: `${I}/goto.php/fold/2000301`, refId: "2000301" }),
        ],
      },
    ]);
  });

  it("keeps no address of a link that may carry a password, nor what a mailto link presets", () => {
    const text = JSON.stringify(blocks(coursePage));
    expect(text).not.toContain("Frage zu");
    expect(text).not.toContain("pwd=");
  });

  it("never lets a course password through, also on the next line or in a password column", () => {
    const text = JSON.stringify(blocks(coursePage));
    for (const secret of ["Igel42", "Hallo99Welt", "Fuchs7Bau", "AbCdEf123", "424242"]) expect(text).not.toContain(secret);
  });

  it("keeps the text before a password marker and drops the rest of its unit", () => {
    expect(page(paragraph("Bitte anmelden (Passwort: Igel42)<br/>Danach gilt Igel42 weiter."))).toEqual([
      { kind: "paragraph", lines: ["Bitte anmelden", null] },
    ]);
    expect(page(paragraph("Passwortsicherheit ist Thema in Woche 3."))).toEqual([
      { kind: "paragraph", lines: ["Passwortsicherheit ist Thema in Woche 3."] },
    ]);
  });

  it("reads nothing from the items, media, forms or text outside the editor", () => {
    expect(blocks(course)).toEqual([
      { kind: "heading", level: 1, lines: ["Willkommen"] },
      { kind: "paragraph", lines: ["Hier liegen alle Unterlagen zur Vorlesung."] },
    ]);
    expect(page(`<div>Freier Text</div><table class="layout"><tr><td>${paragraph("Layout")}</td></tr></table>`)).toEqual([]);
  });

  it("reads a hostile, deeply nested page without exhausting the stack", () => {
    const deep = (open: string, close: string) => `${open.repeat(30_000)}${paragraph("tief")}${close.repeat(30_000)}`;
    expect(page(`${paragraph("oben")}${deep("<div>", "</div>")}`)).toEqual([{ kind: "paragraph", lines: ["oben"] }]);
    const list = `<ul class="ilc_list_u_BulletedList">${"<li>x<ul class=\"ilc_list_u_BulletedList\">".repeat(30_000)}`;
    expect(() => page(paragraph(`<span>${"<b>".repeat(30_000)}fett</span>`) + list)).not.toThrow();
  });

  it("leaves a content page's file list to the items", () => {
    expect(blocks(contentPage)).toEqual([{ kind: "paragraph", lines: ["Bitte vor der ersten Sitzung lesen."] }]);
  });

  it("reads an accordion's heads as headings above their sections, without passwords", () => {
    // Markup as measured on Ovidius (09.11.2026): the caption sits in its own div inside the head.
    const accordion = (head: string, body: string) => `<div class="ilc_va_cntr_VAccordCntr"><div class="ilc_va_icntr_VAccordICntr">` +
      `<div class="il_VAccordionToggleDef"><div class="ilc_va_ihead_VAccordIHead"><div class="ilc_va_ihcap_VAccordIHeadCap">${head}</div>` +
      `</div></div><div class="il_VAccordionContentDef ilAccHideContent"><div class="ilc_va_icont_VAccordICont">${body}</div></div></div></div>`;
    expect(page(accordion("Wichtige Informationen", paragraph("Die Klausur ist am 12.2.")))).toEqual([
      { kind: "heading", level: 3, lines: ["Wichtige Informationen"] },
      { kind: "paragraph", lines: ["Die Klausur ist am 12.2."] },
    ]);
    expect(JSON.stringify(page(accordion("Zugang, Passwort: Igel42", "")))).not.toContain("Igel42");
  });

  it("resolves a link against the page and tells ILIAS's own pages apart", () => {
    const [block] = page(paragraph(`<a href="/ilias.php?baseClass=ilrepositorygui&amp;ref_id=2000301">Ordner</a> ` +
      `<a href="/goto.php/file/2000302/download">Skript</a> <a href="//timms.example.org/tp/9">Video</a>`));
    expect(block && pageLinks([block]).map((link) => link.target)).toEqual([
      { kind: "ilias", url: `${I}/ilias.php?baseClass=ilrepositorygui&ref_id=2000301`, refId: "2000301" },
      { kind: "ilias", url: `${I}/goto.php/file/2000302/download`, refId: "2000302" },
      web("https://timms.example.org/tp/9"),
    ]);
  });

  it("places each link where its text stands, also the same text twice and a link over a line break", () => {
    expect(page(paragraph(`Video <a href="https://timms.example.org/tp/1">  Video </a><br/><a href="https://timms.example.org/tp/2">Teil<br/>zwei</a>`))).toEqual([{
      kind: "paragraph", lines: ["Video Video", "Teil", "zwei"],
      links: [at(6, 11, web("https://timms.example.org/tp/1")), at(0, 4, web("https://timms.example.org/tp/2"), 1), at(0, 4, web("https://timms.example.org/tp/2"), 2)],
    }]);
  });

  it("keeps a link's text and no link for an anchor, a link without text, credentials or a password in the address", () => {
    const html = paragraph(`<a href="#oben">Nach oben</a> <a href="https://example.org/bild"><img src="x.png"/></a> ` +
      `<a href="https://anna:geheim@example.org/">Server</a> <a href="https://zoom.example.org/j/1?pwd=Igel42">Zoom</a> ` +
      `<a name="marke">Marke</a> <a href="javascript:void(0)">Glossar</a>`);
    expect(page(html)).toEqual([{
      kind: "paragraph", lines: ["Nach oben Server Zoom Marke Glossar"], links: [at(28, 35, { kind: "other", scheme: "javascript" })],
    }]);
  });

  it("gives list items and table cells their own links, and drops those a password cut drops", () => {
    const list = `<ul class="ilc_list_u_BulletedList"><li class="ilc_list_item_StandardListItem">Folien</li>` +
      `<li class="ilc_list_item_StandardListItem"><a href="https://lehrbuch.example.org/">Lehrbuch</a></li></ul>`;
    const cell = (text: string) => `<td class="ilc_table_cell_StandardCell1">${paragraph(text)}</td>`;
    const table = `<table class="ilc_table_StandardTable"><tr>${cell("Test")}${cell("Passwort")}</tr>` +
      `<tr>${cell(`<a href="${I}/goto.php/tst/2000390">Test 1</a>`)}${cell(`<a href="https://example.org/igel">Igel42</a>`)}</tr></table>`;
    const unit = paragraph(`<a href="https://example.org/vor">Kurs</a> (Passwort: <a href="https://example.org/nach">Igel42</a>)`);
    expect(page(list + table + unit)).toEqual([
      { kind: "list", items: [["Folien"], ["Lehrbuch"]], links: [[], [at(0, 8, web("https://lehrbuch.example.org/"))]] },
      {
        kind: "table", rows: [[["Test"], [null]], [["Test 1"], [null]]],
        links: [[[], []], [[at(0, 6, { kind: "ilias", url: `${I}/goto.php/tst/2000390`, refId: "2000390" })], []]],
      },
      { kind: "paragraph", lines: ["Kurs", null], links: [at(0, 4, web("https://example.org/vor"))] },
    ]);
  });

  it("makes every line of a section the teacher gave a link that link's text, and a linked section without text no link", () => {
    const target = web("https://umfrage.example.org/e/1");
    const list = `<ul class="ilc_list_u_BulletedList"><li class="ilc_list_item_StandardListItem">Termin 1</li>` +
      `<li class="ilc_list_item_StandardListItem">Termin 2<br/>im Hörsaal 9</li></ul>`;
    const linked = `<a style="display:block;" target="_blank" href="https://umfrage.example.org/e/1" class="ilc_section_Link ilCOPageSection">` +
      `${paragraph(`<strong class="ilc_strong_Strong"><span class="ilc_text_inline_Important">Zur Umfrage</span></strong>`)}${list}</a>`;
    const empty = `<a style="display:block;" href="https://kurse.example.org" class="ilc_section_Block ilCOPageSection">` +
      `${paragraph(`<strong class="ilc_strong_Strong"> </strong>`)}</a>`;
    expect(page(linked + empty)).toEqual([{
      kind: "box", blocks: [
        { kind: "paragraph", lines: ["Zur Umfrage"], links: [at(0, 11, target)] },
        { kind: "list", items: [["Termin 1"], ["Termin 2", "im Hörsaal 9"]], links: [[at(0, 8, target)], [at(0, 8, target), at(0, 12, target, 1)]] },
      ],
    }]);
  });

  it("caps a hostile colspan", () => {
    const [table] = page(`<table class="ilc_table_StandardTable"><tr><td colspan="100000">${paragraph("x")}</td></tr></table>`);
    expect(table?.kind === "table" && table.rows[0]?.length).toBe(20);
  });
});

describe("readContainer with a course page", () => {
  it("returns the page next to the items; links in the page text are no items, page videos are", () => {
    const result = readContainer(parseHtml(coursePage), `${I}/goto.php/crs/2000300`, { today: "2026-11-09", refId: "2000300" });
    if (result.kind !== "ok") throw new Error(`expected ok, got ${result.kind}: ${result.signature}`);
    expect(result.value.items.map((item) => `${item.kind}:${item.title}`)).toEqual(["folder:Übungen", "video:Ablauf der Vorlesung"]);
    expect(result.value.page).toEqual(blocks(coursePage));
  });
});
