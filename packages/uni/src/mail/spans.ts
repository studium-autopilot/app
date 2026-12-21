/**
 * Runs of text in a mail block: links found in text (http, https, mailto and bare addresses), the href filter for HTML links,
 * and merging of neighbouring runs with the same style. Linear on any input: the text is split at whitespace and very long
 * words are never searched.
 */
import type { MailSpan } from "./types";

export interface SpanStyle {
  bold?: boolean;
  italic?: boolean;
}

const MAX_WORD = 2048;
const SCHEMES = ["https://", "http://", "mailto:"];
const ADDRESS = /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){0,8}\.[A-Za-z]{2,24}$/;
const TRAILING = /[.,;:!?'"’”»)\]]+$/;

/** The href when it is http, https or mailto (any case, surrounding whitespace ignored); null for anything else. */
export function safeHref(href: string): string | null {
  const trimmed = href.trim();
  const lower = trimmed.slice(0, 8).toLowerCase();
  if (lower.startsWith("https://") || lower.startsWith("http://"))
    return trimmed.length > lower.indexOf("//") + 2 ? trimmed : null;
  if (lower.startsWith("mailto:")) return trimmed.length > 7 ? trimmed : null;
  return null;
}

function span(text: string, style: SpanStyle, href?: string): MailSpan {
  const out: MailSpan = { text };
  if (style.bold) out.bold = true;
  if (style.italic) out.italic = true;
  if (href) out.href = href;
  return out;
}

/** A link inside a word: where it starts, where it ends, its href. */
function linkIn(word: string): { start: number; end: number; href: string } | null {
  const lower = word.toLowerCase();
  for (const scheme of SCHEMES) {
    const start = lower.indexOf(scheme);
    if (start < 0) continue;
    let end = word.length;
    for (let i = start; i < word.length; i++)
      if ('<>"'.includes(word.charAt(i))) {
        end = i;
        break;
      }
    let link = word.slice(start, end);
    // Trailing punctuation belongs to the sentence; a closing parenthesis only when it has no opening one in the link.
    while (TRAILING.test(link)) {
      const last = link.charAt(link.length - 1);
      if (last === ")" && link.split("(").length >= link.split(")").length) break;
      link = link.slice(0, -1);
    }
    const href = safeHref(link);
    return href ? { start, end: start + link.length, href } : null;
  }
  if (!word.includes("@")) return null;
  const lead = /^[(<"'[«„“]*/.exec(word)?.[0].length ?? 0;
  const address = word.slice(lead).replace(TRAILING, "").replace(/>$/, "");
  return ADDRESS.test(address) ? { start: lead, end: lead + address.length, href: `mailto:${address}` } : null;
}

/** Text as spans, with links where the text has URLs or addresses. */
export function linkify(text: string, style: SpanStyle = {}): MailSpan[] {
  const out: MailSpan[] = [];
  let plain = "";
  for (const piece of text.split(/(\s+)/)) {
    const link = piece.length <= MAX_WORD && !/^\s*$/.test(piece) ? linkIn(piece) : null;
    if (!link) {
      plain += piece;
      continue;
    }
    plain += piece.slice(0, link.start);
    if (plain) out.push(span(plain, style));
    out.push(span(piece.slice(link.start, link.end), style, link.href));
    plain = piece.slice(link.end);
  }
  if (plain) out.push(span(plain, style));
  return out;
}

export function styledSpan(text: string, style: SpanStyle, href: string | null): MailSpan {
  return span(text, style, href ?? undefined);
}

/** Neighbouring spans with the same style become one. */
export function mergeSpans(spans: readonly MailSpan[]): MailSpan[] {
  const out: MailSpan[] = [];
  for (const next of spans) {
    const last = out[out.length - 1];
    if (last && !!last.bold === !!next.bold && !!last.italic === !!next.italic && last.href === next.href) {
      out[out.length - 1] = { ...last, text: last.text + next.text };
    } else out.push(next);
  }
  return out;
}

/** The spans' text, for `MailMessage.text` and length limits. */
export function spansText(spans: readonly MailSpan[]): string {
  return spans.map((part) => part.text).join("");
}
