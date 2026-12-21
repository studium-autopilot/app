/**
 * An HTML body reduced to blocks with the package's own parser. Kept: paragraphs (p, div and the other block elements), line
 * breaks, headings, lists with depth and numbers, blockquotes as quotes, rules, tables (cells of a row joined by " · ", rows
 * as paragraphs, layout tables flattened: a cell with block content gives its own blocks), bold, italic, and links to http,
 * https and mailto. Dropped: the title, scripts, styles, forms' controls, frames, media, hidden elements (`hidden`, inline
 * `display:none` or `visibility:hidden`) and images, of which only a non-empty alt text stays (tracking pixels never).
 *
 * Linear and bounded: the tree is walked without recursion, and reading stops at `maxChars` characters or `maxBlocks` blocks.
 */
import { stripInvisible } from "@studium-autopilot/core";
import { parseHtml, type ElementNode, type HtmlNode } from "../html/tree";
import { cutText, type BodyLimits, type BodyText } from "./plainBlocks";
import { linkify, mergeSpans, safeHref, spansText, styledSpan, type SpanStyle } from "./spans";
import type { MailBlock, MailSpan } from "./types";

// Not "head": a mail that never closes it would have its whole body inside; its title, styles and scripts are skipped anyway.
const SKIP = new Set([
  "title",
  "script",
  "style",
  "template",
  "xml",
  "input",
  "select",
  "textarea",
  "button",
  "option",
  "iframe",
  "frame",
  "frameset",
  "object",
  "embed",
  "video",
  "audio",
  "canvas",
  "svg",
  "math",
  "map",
  "area",
  "meta",
  "link",
]);
const BLOCK = new Set([
  "address",
  "article",
  "aside",
  "blockquote",
  "center",
  "dd",
  "details",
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
  "li",
  "main",
  "nav",
  "ol",
  "p",
  "pre",
  "section",
  "summary",
  "table",
  "ul",
  "body",
  "html",
]);
const HEADING = /^h[1-6]$/;
const CELL_SEPARATOR = " · ";

interface Item {
  depth: number;
  ordinal: number | null;
  emitted: boolean;
}

interface Context extends SpanStyle {
  href: string | null;
  pre: boolean;
  quoteDepth: number;
  listDepth: number;
  list: { ordered: boolean; counter: number } | null;
  block: "paragraph" | "heading" | Item;
}

const ROOT: Context = { href: null, pre: false, quoteDepth: 0, listDepth: 0, list: null, block: "paragraph" };

function isHidden(element: ElementNode): boolean {
  if ("hidden" in element.attrs) return true;
  const style = element.attrs.style ?? "";
  return /(?:^|;)\s*display\s*:\s*none/i.test(style) || /(?:^|;)\s*visibility\s*:\s*hidden/i.test(style);
}

function contextOf(parent: Context, element: ElementNode): Context {
  const name = element.name;
  const style = element.attrs.style ?? "";
  const next: Context = { ...parent };
  if (name === "b" || name === "strong" || /font-weight\s*:\s*(?:bold|[6-9]00)/i.test(style)) next.bold = true;
  if (/font-weight\s*:\s*(?:normal|[1-5]00)/i.test(style)) next.bold = false;
  if (name === "i" || name === "em" || /font-style\s*:\s*italic/i.test(style)) next.italic = true;
  if (name === "a") next.href = safeHref(element.attrs.href ?? "");
  if (name === "pre") next.pre = true;
  if (name === "blockquote") next.quoteDepth = parent.quoteDepth + 1;
  if (name === "ul" || name === "ol") {
    next.listDepth = parent.listDepth + 1;
    const start = Number(element.attrs.start);
    next.list = { ordered: name === "ol", counter: Number.isInteger(start) ? start - 1 : 0 };
  }
  if (name === "li") {
    const ordinal = parent.list?.ordered ? ++parent.list.counter : null;
    next.block = { depth: Math.max(1, parent.listDepth), ordinal, emitted: false };
  }
  if (HEADING.test(name)) next.block = "heading";
  return next;
}

/** Where text collects between two block boundaries. */
function createCollector(limits: BodyLimits) {
  const blocks: MailBlock[] = [];
  let spans: MailSpan[] = [];
  let hasText = false;
  /** The context of a space still to be written between two runs of text (it takes the style of the text it came with). */
  let space: Context | null = null;
  let pendingSeparator = false;
  let lineStart = true;
  let chars = 0;
  let full = false;

  const push = (text: string, context: Context): void => {
    const room = limits.maxChars - chars;
    const piece = text.length > room ? cutText(text, Math.max(0, room)).text : text;
    if (piece.length < text.length) full = true;
    if (!piece) return;
    spans.push(styledSpan(piece, context, context.href));
    chars += piece.length;
    hasText = true;
  };
  const emit = (block: MailBlock): void => {
    if (blocks.length >= limits.maxBlocks) full = true;
    else blocks.push(block);
  };
  const lineBreak = (context: Context): void => {
    if (hasText) push("\n", context);
    lineStart = true;
    space = null;
    pendingSeparator = false;
  };

  return {
    blocks,
    get full() {
      return full;
    },
    lineBreak,
    text(raw: string, context: Context): void {
      if (context.pre) {
        raw.split("\n").forEach((line, index) => {
          if (index > 0) lineBreak(context);
          if (line) push(stripInvisible(line), context);
        });
        lineStart = false;
        return;
      }
      const collapsed = stripInvisible(raw.replace(/[\t\n\f\r \u00a0]+/g, " "));
      const core = collapsed.trim();
      if (!core) {
        if (collapsed && hasText && !lineStart) space ??= context;
        return;
      }
      if (hasText && !lineStart) {
        if (pendingSeparator) push(CELL_SEPARATOR, ROOT);
        else if (space || collapsed.startsWith(" ")) {
          const style = space ?? context;
          // A space between two links, or after one, is no part of either.
          push(" ", style.href === context.href ? style : { ...style, href: null });
        }
      }
      pendingSeparator = false;
      push(core, context);
      lineStart = false;
      space = collapsed.endsWith(" ") ? context : null;
    },
    cellEnd(): void {
      if (hasText && !lineStart) pendingSeparator = true;
    },
    flush(context: Context): void {
      const collected = spans;
      spans = [];
      hasText = false;
      space = null;
      pendingSeparator = false;
      lineStart = true;
      for (const paragraph of splitParagraphs(collected, context.block === "paragraph" || context.quoteDepth > 0)) {
        emit(blockOf(paragraph, context));
      }
    },
    rule(): void {
      emit({ kind: "rule" });
    },
  };
}

/** Spans with links found in their text, trimmed, cut at blank lines when `split` (two <br> are a paragraph break). */
function splitParagraphs(collected: readonly MailSpan[], split: boolean): MailSpan[][] {
  const linked = mergeSpans(collected.flatMap((span) => (span.href ? [span] : linkify(span.text, span))));
  const paragraphs: MailSpan[][] = [[]];
  for (const span of linked) {
    const pieces = split ? span.text.split(/\n[ \n]*\n/) : [span.text];
    pieces.forEach((piece, index) => {
      if (index > 0) paragraphs.push([]);
      if (piece) paragraphs[paragraphs.length - 1]?.push({ ...span, text: piece });
    });
  }
  return paragraphs.map(trimSpans).filter((spans) => spans.length > 0);
}

function trimSpans(spans: MailSpan[]): MailSpan[] {
  const out = spans.map((span) => ({ ...span, text: span.text.replace(/\n{3,}/g, "\n\n") }));
  while (out.length && !(out[0]?.text ?? "").trim()) out.shift();
  while (out.length && !(out[out.length - 1]?.text ?? "").trim()) out.pop();
  const first = out[0];
  const last = out[out.length - 1];
  if (first) first.text = first.text.replace(/^\s+/, "");
  if (last) last.text = last.text.replace(/\s+$/, "");
  return out;
}

function blockOf(spans: MailSpan[], context: Context): MailBlock {
  const block = context.block;
  if (context.quoteDepth > 0) {
    const marker =
      typeof block === "object" && !block.emitted ? (block.ordinal !== null ? `${block.ordinal}. ` : "• ") : "";
    if (typeof block === "object") block.emitted = true;
    return { kind: "quote", spans: marker ? [{ text: marker }, ...spans] : spans, depth: context.quoteDepth };
  }
  if (block === "heading") return { kind: "heading", spans };
  if (block === "paragraph" || block.emitted) return { kind: "paragraph", spans };
  block.emitted = true;
  return { kind: "item", spans, depth: block.depth, ordinal: block.ordinal };
}

type Step = { node: HtmlNode; context: Context } | { leave: ElementNode; context: Context };

export function htmlToBlocks(html: string, limits: BodyLimits): BodyText {
  const collector = createCollector(limits);
  const root = parseHtml(html);
  const pending: Step[] = [];
  const enqueue = (element: ElementNode, context: Context): void => {
    for (let i = element.children.length - 1; i >= 0; i--) {
      const child = element.children[i];
      if (child) pending.push({ node: child, context });
    }
  };
  enqueue(root, ROOT);
  while (pending.length && !collector.full) {
    const step = pending.pop();
    if (!step) break;
    if ("leave" in step) {
      const name = step.leave.name;
      if (name === "td" || name === "th") collector.cellEnd();
      else if (BLOCK.has(name) || name === "tr") collector.flush(step.context);
      continue;
    }
    const { node, context } = step;
    if (node.type === "text") {
      collector.text(node.text, context);
      continue;
    }
    const name = node.name;
    if (SKIP.has(name) || isHidden(node)) continue;
    if (name === "br") collector.lineBreak(context);
    else if (name === "hr") {
      collector.flush(context);
      collector.rule();
    } else if (name === "img") {
      const tiny = ["width", "height"].some((size) => /^\s*[01](?:px)?\s*$/.test(node.attrs[size] ?? ""));
      const alt = (node.attrs.alt ?? "").trim();
      if (alt && !tiny) collector.text(` ${alt} `, context);
    } else {
      const inner = contextOf(context, node);
      if (BLOCK.has(name) || name === "tr") collector.flush(context);
      pending.push({ leave: node, context: inner });
      enqueue(node, inner);
    }
  }
  collector.flush(ROOT);
  return { blocks: collector.blocks, text: blocksText(collector.blocks), truncated: collector.full };
}

/** Blocks as plain text for quoting: links keep their address, items their marker, quotes their "> ". */
export function blocksText(blocks: readonly MailBlock[]): string {
  const parts: string[] = [];
  let previous: MailBlock["kind"] | null = null;
  for (const block of blocks) {
    const text = block.kind === "rule" ? "----" : spansText(block.spans.map(withAddress));
    const line =
      block.kind === "item"
        ? `${"  ".repeat(block.depth - 1)}${block.ordinal !== null ? `${block.ordinal}.` : "-"} ${text}`
        : block.kind === "quote"
          ? text
              .split("\n")
              .map((row) => `${">".repeat(block.depth)} ${row}`.trimEnd())
              .join("\n")
          : text;
    if (parts.length) parts.push(previous === "item" && block.kind === "item" ? "\n" : "\n\n");
    parts.push(line);
    previous = block.kind;
  }
  return parts.join("");
}

function withAddress(span: MailSpan): MailSpan {
  if (!span.href) return span;
  const address = span.href.replace(/^mailto:/i, "");
  return span.text.includes(address) ? span : { ...span, text: `${span.text} <${address}>` };
}
