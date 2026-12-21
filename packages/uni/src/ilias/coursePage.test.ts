import { describe, expect, it } from "vitest";
import contentPage from "../../fixtures/ilias-pages/content-page.html?raw";
import coursePage from "../../fixtures/ilias-pages/course-page.html?raw";
import course from "../../fixtures/ilias-pages/course.html?raw";
import { byId } from "../html/query";
import { parseHtml } from "../html/tree";
import { readCoursePage, type PageBlock } from "./coursePage";
import { readContainer } from "./listing";
import { pageLinks } from "./pageLinks";

const I = "https://ovidius.uni-tuebingen.de";
const PAGE_URL = `${I}/goto.php/crs/2000300`;
const blocks = (html: string): PageBlock[] => readCoursePage(byId(parseHtml(html), "il_center_col")!, PAGE_URL);
const page = (body: string) => blocks(`<div id="il_center_col">${body}</div>`);
const paragraph = (text: string) => `<p class="ilc_Paragraph ilc_text_block_Standard">${text}</p>`;

describe("readCoursePage", () => {
  it("reads headings, tables, lists, boxes and links while stripping passwords and credentials", () => {
    const out = blocks(coursePage);
    expect(out.map((b) => b.kind)).toEqual([
      "heading",
      "paragraph",
      "paragraph",
      "table",
      "paragraph",
      "table",
      "list",
      "box",
      "box",
      "paragraph",
      "paragraph",
      "paragraph",
      "paragraph",
    ]);
    const text = JSON.stringify(out);
    for (const secret of ["Igel42", "Hallo99Welt", "Fuchs7Bau", "AbCdEf123", "424242", "pwd=", "Frage zu"]) {
      expect(text).not.toContain(secret);
    }
    expect(pageLinks(out).map((l) => l.target)).toContainEqual({
      kind: "ilias",
      url: `${I}/goto.php/fold/2000301`,
      refId: "2000301",
    });
    expect(pageLinks(out).map((l) => l.target)).toContainEqual({ kind: "mail", address: "tutorium@example.org" });
    expect(pageLinks(out).map((l) => l.target)).toContainEqual({
      kind: "web",
      url: "https://evaluation.example.org/umfrage/4711",
    });
  });

  it("reads accordions and linked sections, leaves items/media/file-lists out, and survives hostile nesting", () => {
    expect(blocks(course)).toEqual([
      { kind: "heading", level: 1, lines: ["Willkommen"] },
      { kind: "paragraph", lines: ["Hier liegen alle Unterlagen zur Vorlesung."] },
    ]);
    expect(blocks(contentPage)).toEqual([{ kind: "paragraph", lines: ["Bitte vor der ersten Sitzung lesen."] }]);

    const accordion =
      `<div class="ilc_va_cntr_VAccordCntr"><div class="ilc_va_icntr_VAccordICntr">` +
      `<div class="il_VAccordionToggleDef"><div class="ilc_va_ihead_VAccordIHead"><div class="ilc_va_ihcap_VAccordIHeadCap">Klausur</div></div></div>` +
      `<div class="il_VAccordionContentDef ilAccHideContent"><div class="ilc_va_icont_VAccordICont">${paragraph("Am 12.2.")}</div></div></div></div>`;
    expect(page(accordion)).toEqual([
      { kind: "heading", level: 3, lines: ["Klausur"] },
      { kind: "paragraph", lines: ["Am 12.2."] },
    ]);

    const linkedSection = `<a style="display:block;" href="https://umfrage.example.org/e/1" class="ilc_section_Link ilCOPageSection">${paragraph("Zur Umfrage")}</a>`;
    expect(page(linkedSection)).toEqual([
      {
        kind: "box",
        blocks: [
          {
            kind: "paragraph",
            lines: ["Zur Umfrage"],
            links: [{ line: 0, start: 0, end: 11, target: { kind: "web", url: "https://umfrage.example.org/e/1" } }],
          },
        ],
      },
    ]);

    const deep = `${"<div>".repeat(30_000)}${paragraph("tief")}${"</div>".repeat(30_000)}`;
    expect(page(`${paragraph("oben")}${deep}`)).toEqual([{ kind: "paragraph", lines: ["oben"] }]);

    const read = readContainer(parseHtml(coursePage), PAGE_URL, { today: "2026-11-09", refId: "2000300" });
    expect(read.kind === "ok" && read.value.items.map((item) => `${item.kind}:${item.title}`)).toEqual([
      "folder:Übungen",
      "video:Ablauf der Vorlesung",
    ]);
  });
});
