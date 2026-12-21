import { describe, expect, it } from "vitest";
// Core's test helper by path: test-only, so neither package's public API carries it.
import { threadCpu } from "../../../core/src/testing/threadCpu";
import { decodeEntities } from "./entities";
import { attr, closest, findAll, findFirst, hasClass, rawText, textOf } from "./query";
import { parseHtml, type ElementNode } from "./tree";

const byIdIn = (root: ElementNode, id: string) => findFirst(root, (e) => attr(e, "id") === id);

describe("decodeEntities", () => {
  it("decodes numeric and named references in one pass", () => {
    expect(decodeEntities("https&#x3a;&#x2f;&#x2f;a&#X2F;b&#43;c&#x2b")).toBe("https://a/b+c+");
    expect(decodeEntities("a&amp;b &lt;&gt; &quot;x&quot; &apos;")).toBe('a&b <> "x" \'');
    expect(decodeEntities("&amp;#x2b;")).toBe("&#x2b;");
    expect(decodeEntities("&unbekannt; &amp ohne &copy;")).toBe("&unbekannt; &amp ohne ©");
    expect(decodeEntities("&auml;&szlig;&colon;&sol;")).toBe("äß:/");
  });
  it("maps C1 references like the HTML standard and replaces invalid code points", () => {
    expect(decodeEntities("&#150;&#128;")).toBe("–€");
    expect(
      decodeEntities("&#0;&#x110000;&#xD800;")
        .split("")
        .map((c) => c.codePointAt(0)),
    ).toEqual([0xfffd, 0xfffd, 0xfffd]);
    expect(decodeEntities("&#x1F600;").codePointAt(0)).toBe(0x1f600);
    expect(decodeEntities("&nbsp;").codePointAt(0)).toBe(0xa0);
  });
});

describe("parseHtml", () => {
  it("handles entities, void elements, raw text, comments and implied end tags", () => {
    const root = parseHtml(
      '<!DOCTYPE html><div id="a" class=" x  y ">A&amp;B &auml;&#228;&#xE4; &unbekannt; &copy=1<br><img src="i.png">' +
        '<script>var s = "<div id=\'falsch\'>";</script><!-- <div id="kommentar"> --><span title="a > b">C</span></div>' +
        '<P>eins<P>zwei<ul><li>1<li>2</ul><table><tr><td>a<td>b<tr><td>c</table><svg><path d="M0"/><circle/></svg><i>ende</b></i>',
    );
    const a = byIdIn(root, "a");
    expect(hasClass(a, "x") && hasClass(a, "y") && !hasClass(a, "z")).toBe(true);
    expect(textOf(a)).toBe("A&B äää &unbekannt; &copy=1 C");
    expect(byIdIn(root, "falsch")).toBeNull();
    expect(byIdIn(root, "kommentar")).toBeNull();
    expect(
      attr(
        findFirst(root, (e) => e.name === "span"),
        "title",
      ),
    ).toBe("a > b");
    expect(findAll(root, (e) => e.name === "p")).toHaveLength(2);
    expect(findAll(root, (e) => e.name === "li").map(textOf)).toEqual(["1", "2"]);
    expect(findAll(root, (e) => e.name === "td").map(textOf)).toEqual(["a", "b", "c"]);
    expect(findAll(root, (e) => e.name === "tr")).toHaveLength(2);
    expect(findFirst(root, (e) => e.name === "circle")?.parent?.name).toBe("svg");
    expect(textOf(findFirst(root, (e) => e.name === "i"))).toBe("ende");
  });

  it("never throws on broken input", () => {
    for (const input of [
      "",
      "<",
      "<<>>",
      "<div",
      "<a href='x",
      "</div></div>",
      "<!--",
      "<script>",
      '<x y="',
      "&#xFFFFFFF;",
    ]) {
      expect(() => textOf(parseHtml(input))).not.toThrow();
    }
  });

  it("keeps the first of duplicate attributes and survives a __proto__ attribute", () => {
    const root = parseHtml('<a href="1" href="2" __proto__="x" constructor="y">t</a>');
    const a = findFirst(root, (e) => e.name === "a");
    expect(attr(a, "href")).toBe("1");
    expect(attr(a, "__proto__")).toBe("x");
    expect(attr(a, "toString")).toBe("");
  });

  it("an end tag does not close elements across a table cell", () => {
    const root = parseHtml(
      '<div id="outer"><table><tr><td><span>a</div>b</span></td><td>c</td></tr></table><p id="after">d</p></div>',
    );
    const cells = findAll(root, (e) => e.name === "td");
    expect(cells.map(textOf)).toEqual(["ab", "c"]);
    expect(closest(byIdIn(root, "after") as ElementNode, (e) => attr(e, "id") === "outer")).not.toBeNull();
    // </td> inside a nested table closes only the nested cell
    const nested = parseHtml("<table><tr><td>x<table><tr><td>y</td></tr></table>z</td></tr></table>");
    expect(findAll(nested, (e) => e.name === "td").map(textOf)).toEqual(["x y z", "y"]);
    // </table> closes its open cells
    const closed = parseHtml("<table><tr><td>a</table><b>after</b>");
    expect(findFirst(closed, (e) => e.name === "b")?.parent?.name).toBe("#document");
  });

  it("a block start closes an open paragraph only outside a cell", () => {
    const root = parseHtml("<p>one<span>two<div>three</div></span></p><table><tr><td><div>x</div></td></tr></table>");
    expect(findFirst(root, (e) => e.name === "div")?.parent?.name).toBe("#document");
    const cell = parseHtml("<p>a<table><tr><td>b<div>c</div></td></tr></table>");
    expect(findFirst(cell, (e) => e.name === "div")?.parent?.name).toBe("td");
  });

  it("drops a nested form start tag, like browsers", () => {
    const root = parseHtml('<form id="f1"><input name="a"><form id="f2"><input name="b"></form><input name="c">');
    expect(findAll(root, (e) => e.name === "form").map((f) => attr(f, "id"))).toEqual(["f1"]);
    expect(findFirst(root, (e) => attr(e, "name") === "b")?.parent?.name).toBe("form");
  });

  it("keeps whitespace inside <pre>, and closes '/>' only in SVG and MathML, as browsers do", () => {
    const pre = findFirst(parseHtml("<pre>a\n  b\n\n<b>c</b>\n\n</pre>"), (e) => e.name === "pre");
    expect(pre?.children.map((child) => (child.type === "text" ? child.text : `<${child.name}>`))).toEqual([
      "a\n  b\n\n",
      "<b>",
      "\n\n",
    ]);
    const root = parseHtml('<div id="leer"/><span id="drin">x</span><svg><g/><rect/></svg>');
    expect(byIdIn(root, "drin")?.parent?.attrs.id).toBe("leer");
    expect(findFirst(root, (e) => e.name === "rect")?.parent?.name).toBe("svg");
  });

  it("reads the raw text of a deep tree without recursion", () => {
    const deep = parseHtml(`${"<span>".repeat(50_000)}tief${"</span>".repeat(50_000)}`);
    expect(rawText(deep)).toBe("tief");
  });

  it("stays fast and correct on hostile input", () => {
    const hostile =
      "<div>".repeat(100_000) + "</span>".repeat(100_000) + "<li><ul>" + "<div>".repeat(1000) + "<li>x".repeat(100_000);
    const { ms } = threadCpu(() => {
      parseHtml(hostile);
      parseHtml("</a".repeat(50_000));
    });
    expect(ms).toBeLessThan(3000);
    const root = parseHtml("<div id=a><p>eins<span>zwei</div><b>drei</b></i>");
    expect(textOf(byIdIn(root, "a"))).toBe("einszwei");
    expect(findFirst(root, (e) => e.name === "b")?.parent?.name).toBe("#document");
    const list = parseHtml("<ul><li>1<li>2<ul><li>a</ul><li>3</ul>");
    expect(findAll(list, (e) => e.name === "li").map((e) => e.parent?.name)).toEqual(["ul", "ul", "ul", "ul"]);
  });
});
