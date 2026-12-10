import { describe, expect, it } from "vitest";
import { lineRuns, linkTarget, pageLinks, type LinkTarget, type PageLink } from "./pageLinks";

const PAGE = "https://ovidius.uni-tuebingen.de/goto.php/crs/2000300";
const timms: LinkTarget = { kind: "web", url: "https://timms.example.org/tp/1" };

describe("linkTarget", () => {
  it("keeps http and https, resolved against the page, ILIAS's own with the ref id", () => {
    expect(linkTarget(" https://timms.example.org/tp/1 ", PAGE)).toEqual(timms);
    expect(linkTarget("http://lehrbuch.example.org/kapitel 2", PAGE)).toEqual({ kind: "web", url: "http://lehrbuch.example.org/kapitel%202" });
    expect(linkTarget("/goto.php/fold/2000301", PAGE)).toEqual({ kind: "ilias", url: "https://ovidius.uni-tuebingen.de/goto.php/fold/2000301", refId: "2000301" });
    expect(linkTarget("https://ovidius.uni-tuebingen.de/ilias.php?baseClass=ilDashboardGUI", PAGE))
      .toEqual({ kind: "ilias", url: "https://ovidius.uni-tuebingen.de/ilias.php?baseClass=ilDashboardGUI", refId: null });
    expect(linkTarget("https://timms.exam\nple.org/tp/1", PAGE)).toEqual(timms);
  });

  it("keeps a mailto link's addresses and nothing it presets", () => {
    expect(linkTarget("mailto:tutorium@example.org", PAGE)).toEqual({ kind: "mail", address: "tutorium@example.org" });
    expect(linkTarget("MAILTO:Tutorium%40example.org?subject=Blatt%203&body=Hallo&cc=chef@example.org", PAGE))
      .toEqual({ kind: "mail", address: "Tutorium@example.org" });
    expect(linkTarget("mailto:anna@example.org, ben@example.org", PAGE)).toEqual({ kind: "mail", address: "anna@example.org, ben@example.org" });
    for (const href of ["mailto:", "mailto:?subject=Frage", "mailto:kein-adresse", "mailto:%E0%A4%A", "mailto:a@b@example.org", "mailto:anna@example.org;x"]) {
      expect(linkTarget(href, PAGE)).toEqual({ kind: "other", scheme: "mailto" });
    }
  });

  it("names the scheme of a link the app doesn't open, never its address", () => {
    expect(linkTarget("tel:+497071290", PAGE)).toEqual({ kind: "other", scheme: "tel" });
    expect(linkTarget("JavaScript:alert(1)", PAGE)).toEqual({ kind: "other", scheme: "javascript" });
    expect(linkTarget("webcal://example.org/kalender.ics", PAGE)).toEqual({ kind: "other", scheme: "webcal" });
    expect(linkTarget("https://", PAGE)).toEqual({ kind: "other", scheme: "https" });
    expect(linkTarget("seite.html", "kein Link")).toEqual({ kind: "other", scheme: "" });
  });

  it("is no link for an anchor, an empty address or one that may carry a password", () => {
    for (const href of ["", "  ", "#oben", "https://anna:geheim@example.org/", "https://zoom.example.org/j/1?pwd=Igel42", "https://example.org/?pw=4711"]) {
      expect(linkTarget(href, PAGE)).toBeNull();
    }
  });
});

describe("lineRuns", () => {
  const link = (start: number, end: number, target: LinkTarget, line = 0): PageLink => ({ line, start, end, target });

  it("cuts a line at its links, in order", () => {
    expect(lineRuns("Teil 1 / Teil 2", 0, [link(0, 6, timms), link(9, 15, timms)])).toEqual([
      { text: "Teil 1", target: timms },
      { text: " / ", target: null },
      { text: "Teil 2", target: timms },
    ]);
    const tutorium = { kind: "mail", address: "tutorium@example.org" } as const;
    expect(lineRuns("Fragen an das Tutorium", 0, [link(10, 22, tutorium)])).toEqual([
      { text: "Fragen an ", target: null },
      { text: "das Tutorium", target: tutorium },
    ]);
    expect(lineRuns("Aufzeichnungen bei TIMMS.", 0, [link(19, 24, timms)])).toEqual([
      { text: "Aufzeichnungen bei ", target: null },
      { text: "TIMMS", target: timms },
      { text: ".", target: null },
    ]);
  });

  it("reads plain where nothing opens: another line's links, another scheme, a place outside the line, no links at all", () => {
    const plain = [{ text: "Fragen an das Tutorium", target: null }];
    expect(lineRuns("Fragen an das Tutorium", 0, undefined)).toEqual(plain);
    expect(lineRuns("Fragen an das Tutorium", 0, [link(10, 22, timms, 1)])).toEqual(plain);
    expect(lineRuns("Fragen an das Tutorium", 0, [link(10, 22, { kind: "other", scheme: "tel" })])).toEqual(plain);
    expect(lineRuns("Fragen an das Tutorium", 0, [link(10, 40, timms), link(5, 3, timms)])).toEqual(plain);
    expect(lineRuns("", 0, [])).toEqual([{ text: "", target: null }]);
  });
});

describe("pageLinks", () => {
  it("lists a page's links in reading order, boxes, items and cells included", () => {
    const a = { line: 0, start: 0, end: 1, target: timms };
    const b = { ...a, line: 1 };
    expect(pageLinks([
      { kind: "paragraph", lines: ["x"], links: [a] },
      { kind: "box", blocks: [{ kind: "list", items: [["x"], ["y", "z"]], links: [[], [b]] }] },
      { kind: "table", rows: [[["x"], ["y"]]], links: [[[], [a, b]]] },
      { kind: "heading", level: 2, lines: ["ohne"] },
    ])).toEqual([a, b, a, b]);
  });
});
