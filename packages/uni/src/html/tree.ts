/**
 * The one HTML parser: a small tree builder that knows what ILIAS, the IdP and Alma pages need (void elements, raw text,
 * comments, entities, implied end tags of p, li, dt/dd, table parts and options). It never throws and stays linear on
 * hostile input: per tag name it remembers where open elements sit on the stack, so closing never scans the whole stack.
 *
 * As in browsers, "/>" closes only inside SVG and MathML: a "<div/>" opens a div. Text inside <pre> keeps its whitespace.
 *
 * End tags don't close across a table cell: "</div>" inside a <td> whose div was opened outside the table is ignored, as in
 * browsers. Without that, one stray end tag in a cell would hoist the rest of the page out of its container.
 */
import { decodeEntities } from "./entities";

export interface ElementNode {
  readonly type: "element";
  /** Lower case; "#document" for the root. */
  readonly name: string;
  /** Lower-case names, decoded values; the first occurrence of a name wins. */
  readonly attrs: Readonly<Record<string, string>>;
  readonly children: readonly HtmlNode[];
  readonly parent: ElementNode | null;
}

export interface TextNode {
  readonly type: "text";
  /** Decoded; whitespace-only runs are kept as one space, except inside <pre>. */
  readonly text: string;
}

export type HtmlNode = ElementNode | TextNode;

interface MutableElement extends ElementNode {
  readonly children: HtmlNode[];
}

const VOID = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);
const RAW_TEXT = new Set(["script", "style", "xmp", "iframe", "noembed", "noframes"]);
const ESCAPABLE_RAW_TEXT = new Set(["textarea", "title"]);
const CLOSES_P = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "details",
  "div",
  "dl",
  "fieldset",
  "figcaption",
  "figure",
  "footer",
  "form",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "header",
  "hr",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "table",
  "ul",
]);
const P_SCOPE = ["td", "th", "table", "caption", "button", "template"];
const TABLE_PARTS = new Set(["td", "th", "tr", "tbody", "thead", "tfoot", "caption"]);
const CELL_SCOPE = ["td", "th", "table", "caption", "template"];
const TABLE_SECTIONS = ["tbody", "thead", "tfoot", "tr", "td", "th"];

/** Opening X closes the topmost open element of `closes`, unless one of `boundary` is open above it. */
const IMPLIED: Readonly<Record<string, { closes: readonly string[]; boundary: readonly string[] }>> = {
  li: { closes: ["li"], boundary: ["ul", "ol", "menu"] },
  dt: { closes: ["dt", "dd"], boundary: ["dl"] },
  dd: { closes: ["dt", "dd"], boundary: ["dl"] },
  tr: { closes: ["tr", "td", "th"], boundary: ["table", "tbody", "thead", "tfoot"] },
  td: { closes: ["td", "th"], boundary: ["tr", "table"] },
  th: { closes: ["td", "th"], boundary: ["tr", "table"] },
  option: { closes: ["option"], boundary: ["select", "datalist"] },
  optgroup: { closes: ["optgroup", "option"], boundary: ["select"] },
  tbody: { closes: TABLE_SECTIONS, boundary: ["table"] },
  thead: { closes: TABLE_SECTIONS, boundary: ["table"] },
  tfoot: { closes: TABLE_SECTIONS, boundary: ["table"] },
};

const FOREIGN = ["svg", "math"];
const WHITESPACE = /[\t\n\f\r ]/;
const START_TAG = /<([A-Za-z][^\t\n\f\r />]*)/y;
const END_TAG = /<\/([A-Za-z][^\t\n\f\r />]*)/y;

function createAttrs(): Record<string, string> {
  return Object.create(null) as Record<string, string>;
}

/** Attributes from `index` (after the tag name) up to ">". */
function readAttributes(
  html: string,
  index: number,
): { attrs: Record<string, string>; end: number; selfClosing: boolean } {
  const attrs = createAttrs();
  const length = html.length;
  let i = index;
  let selfClosing = false;
  while (i < length) {
    const c = html.charAt(i);
    if (WHITESPACE.test(c)) {
      i++;
      continue;
    }
    if (c === ">") return { attrs, end: i + 1, selfClosing };
    if (c === "/") {
      selfClosing = html.charAt(i + 1) === ">";
      i++;
      continue;
    }
    selfClosing = false;
    const start = i;
    i++; // the first character may be "=" (as in the HTML standard)
    while (i < length && !WHITESPACE.test(html.charAt(i)) && !"/>=".includes(html.charAt(i))) i++;
    const name = html.slice(start, i).toLowerCase();
    while (i < length && WHITESPACE.test(html.charAt(i))) i++;
    let value = "";
    if (html.charAt(i) === "=") {
      i++;
      while (i < length && WHITESPACE.test(html.charAt(i))) i++;
      const quote = html.charAt(i);
      if (quote === '"' || quote === "'") {
        const close = html.indexOf(quote, i + 1);
        const stop = close < 0 ? length : close;
        value = html.slice(i + 1, stop);
        i = stop + 1;
      } else {
        const from = i;
        while (i < length && !WHITESPACE.test(html.charAt(i)) && html.charAt(i) !== ">") i++;
        value = html.slice(from, i);
      }
    }
    if (!(name in attrs)) attrs[name] = decodeEntities(value);
  }
  return { attrs, end: length, selfClosing };
}

export function parseHtml(input: string): ElementNode {
  const html = String(input);
  const root: MutableElement = { type: "element", name: "#document", attrs: createAttrs(), children: [], parent: null };
  const stack: MutableElement[] = [root];
  const positions = new Map<string, number[]>();
  const top = (): MutableElement => stack[stack.length - 1] ?? root;
  const topmost = (name: string): number => {
    const list = positions.get(name);
    return list && list.length ? (list[list.length - 1] ?? 0) : 0;
  };
  const highest = (names: readonly string[]): number => names.reduce((max, name) => Math.max(max, topmost(name)), 0);
  const push = (element: MutableElement): void => {
    const list = positions.get(element.name);
    if (list) list.push(stack.length);
    else positions.set(element.name, [stack.length]);
    stack.push(element);
  };
  const truncate = (depth: number): void => {
    while (stack.length > depth) {
      const element = stack.pop();
      if (element) positions.get(element.name)?.pop();
    }
  };
  const addText = (text: string): void => {
    if (!text) return;
    top().children.push({
      type: "text",
      text: /[^\t\n\f\r ]/.test(text) || topmost("pre") ? decodeEntities(text) : " ",
    });
  };

  const length = html.length;
  let i = 0;
  while (i < length) {
    const lt = html.indexOf("<", i);
    if (lt < 0) {
      addText(html.slice(i));
      break;
    }
    if (lt > i) addText(html.slice(i, lt));
    i = lt;
    if (html.startsWith("<!--", i)) {
      const close = html.indexOf("-->", i + 4);
      i = close < 0 ? length : close + 3;
      continue;
    }
    const next = html.charAt(i + 1);
    if (next === "!" || next === "?") {
      const close = html.indexOf(">", i + 2);
      i = close < 0 ? length : close + 1;
      continue;
    }
    if (next === "/") {
      END_TAG.lastIndex = i;
      const match = END_TAG.exec(html);
      if (!match) {
        addText("<");
        i++;
        continue;
      }
      const close = html.indexOf(">", i);
      i = close < 0 ? length : close + 1;
      const name = (match[1] ?? "").toLowerCase();
      const depth = topmost(name);
      if (!depth) continue;
      const boundary = name === "table" ? [] : TABLE_PARTS.has(name) ? ["table"] : CELL_SCOPE;
      if (highest(boundary) > depth) continue;
      truncate(depth);
      continue;
    }
    START_TAG.lastIndex = i;
    const match = START_TAG.exec(html);
    if (!match) {
      addText("<");
      i++;
      continue;
    }
    const name = (match[1] ?? "").toLowerCase();
    const attributes = readAttributes(html, i + match[0].length);
    i = attributes.end;
    if (name === "form" && topmost("form")) continue; // browsers drop a nested <form>
    if (CLOSES_P.has(name)) {
      const depth = topmost("p");
      if (depth && highest(P_SCOPE) < depth) truncate(depth);
    }
    const implied = IMPLIED[name];
    if (implied) {
      const depth = highest(implied.closes);
      if (depth && highest(implied.boundary) < depth) truncate(depth);
    }
    const parent = top();
    const element: MutableElement = { type: "element", name, attrs: attributes.attrs, children: [], parent };
    parent.children.push(element);
    if (VOID.has(name) || (attributes.selfClosing && (FOREIGN.includes(name) || highest(FOREIGN) > 0))) continue;
    if (RAW_TEXT.has(name) || ESCAPABLE_RAW_TEXT.has(name)) {
      const endPattern = new RegExp(`</${name}[\\t\\n\\f\\r />]`, "ig");
      endPattern.lastIndex = i;
      const end = endPattern.exec(html);
      const stop = end ? end.index : length;
      const raw = html.slice(i, stop);
      if (raw) element.children.push({ type: "text", text: RAW_TEXT.has(name) ? raw : decodeEntities(raw) });
      const close = end ? html.indexOf(">", stop) : -1;
      i = close < 0 ? length : close + 1;
      continue;
    }
    push(element);
  }
  return root;
}
