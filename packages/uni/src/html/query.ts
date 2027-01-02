/** Small queries over the parsed tree. Searches walk in document order without recursion (deep pages can't overflow). */
import type { ElementNode, HtmlNode } from "./tree";

export type ElementTest = (element: ElementNode) => boolean;

const BLOCK = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "br",
  "dd",
  "div",
  "dl",
  "dt",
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
  "li",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "tr",
  "ul",
]);
const HIDDEN_TEXT = new Set(["script", "style", "template", "noscript"]);

function isElement(node: HtmlNode | null | undefined): node is ElementNode {
  return node?.type === "element";
}

function walk(root: ElementNode, visit: (element: ElementNode) => boolean): void {
  const pending: HtmlNode[] = [];
  for (let i = root.children.length - 1; i >= 0; i--) pending.push(root.children[i] as HtmlNode);
  while (pending.length) {
    const node = pending.pop();
    if (!isElement(node)) continue;
    if (visit(node)) return;
    for (let i = node.children.length - 1; i >= 0; i--) pending.push(node.children[i] as HtmlNode);
  }
}

/** Every descendant element passing `test`, in document order. */
export function findAll(root: ElementNode, test: ElementTest): ElementNode[] {
  const found: ElementNode[] = [];
  walk(root, (element) => {
    if (test(element)) found.push(element);
    return false;
  });
  return found;
}

export function findFirst(root: ElementNode, test: ElementTest): ElementNode | null {
  let found: ElementNode | null = null;
  walk(root, (element) => {
    if (!test(element)) return false;
    found = element;
    return true;
  });
  return found;
}

/** The nearest ancestor (not the element itself) passing `test`. */
export function closest(element: ElementNode, test: ElementTest): ElementNode | null {
  for (let node = element.parent; node && node.name !== "#document"; node = node.parent) if (test(node)) return node;
  return null;
}

export function attr(element: ElementNode | null, name: string): string {
  return element?.attrs[name] ?? "";
}

export function hasAttr(element: ElementNode | null, name: string): boolean {
  return element !== null && name in element.attrs;
}

export function hasClass(element: ElementNode | null, className: string): boolean {
  const value = element?.attrs.class;
  return !!value && value.split(/[\t\n\f\r ]+/).includes(className);
}

export function byId(root: ElementNode, id: string): ElementNode | null {
  return findFirst(root, (element) => element.attrs.id === id);
}

/** Visible text: block elements separate words, script/style/template/noscript are skipped, whitespace collapsed. */
export function textOf(node: HtmlNode | null): string {
  return visibleText(node).replace(/\s+/g, " ").trim();
}

/** `textOf` with its lines: each block element, `<br>` and line break of the text starts one. */
export function linesOf(node: HtmlNode | null): string {
  return visibleText(node)
    .replace(/[^\S\n]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

function visibleText(node: HtmlNode | null): string {
  if (!node) return "";
  const parts: string[] = [];
  const pending: (HtmlNode | "\n")[] = [node];
  while (pending.length) {
    const item = pending.pop();
    if (item === undefined) break;
    if (item === "\n") {
      parts.push("\n");
      continue;
    }
    if (item.type === "text") {
      parts.push(item.text);
      continue;
    }
    if (HIDDEN_TEXT.has(item.name)) continue;
    const block = BLOCK.has(item.name);
    if (block) pending.push("\n");
    for (let i = item.children.length - 1; i >= 0; i--) pending.push(item.children[i] as HtmlNode);
    if (block) pending.push("\n");
  }
  return parts.join("");
}

/** Text content as written, including script bodies (for reading values out of inline scripts). */
export function rawText(element: ElementNode): string {
  const parts: string[] = [];
  const pending: HtmlNode[] = [];
  for (let i = element.children.length - 1; i >= 0; i--) pending.push(element.children[i] as HtmlNode);
  while (pending.length) {
    const node = pending.pop();
    if (!node) break;
    if (node.type === "text") parts.push(node.text);
    else for (let i = node.children.length - 1; i >= 0; i--) pending.push(node.children[i] as HtmlNode);
  }
  return parts.join("");
}

export function previousElementSibling(element: ElementNode): ElementNode | null {
  const siblings = element.parent?.children ?? [];
  for (let i = siblings.indexOf(element) - 1; i >= 0; i--) {
    const sibling = siblings[i];
    if (isElement(sibling)) return sibling;
  }
  return null;
}
