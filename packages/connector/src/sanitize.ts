/**
 * Text from ILIAS, the central data, the Studierendenwerk and the student's own to-dos reaches the agent as data. Lecture pages
 * and fellow students' uploads are the realistic attacker text, and "marked untrusted" alone is theatre (MCP-Risiken 01.11. §3),
 * so every string of a result, an error's message and hint included, is cleaned by the prototype's rules (`sauber`): entities
 * decoded first, so an escaped tag can't come back as a tag; invisible, tag and direction characters removed (core's
 * `cleanText`); no active Markdown (a link becomes its text, an image a mark), no HTML, no `javascript:`, `data:` and the like;
 * and foreign addresses only as their host, with or without a scheme, so a result never carries an address an agent could fetch
 * with data appended. A word is read for an address as a URL parser reads it: percent-decoded, in NFKC, with IDNA's full stops, a
 * backslash for a slash, any script, a trailing dot. An address inside a word (`_https://…`) is read the same way. `link` fields are the
 * app's own ILIAS, Alma and central links: kept only as HTTPS on the hosts the central data may link to, in a form every URL parser
 * reads alike, else dropped.
 */
import { cleanText, hasInvisible, isAllowedLink, nfkc, SOURCE_LINK_DOMAINS, truncate } from "@studium-autopilot/core";
import { parseUrl } from "@studium-autopilot/uni";
import { images, links, tags, wikiImages } from "./sanitizeMarkup";

const UNIVERSITY = /(^|\.)uni-tuebingen\.de$/;
/** A host as DNS spells it: ASCII labels between single dots. A university page is kept whole only on such a host. */
const DNS_NAME = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*$/;
const SCHEME_CHARS = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+.-";
/**
 * What any rule below could change, besides core's invisible characters: markup characters and entities, a scheme, `www.`, `//`,
 * a dot with a path after it, a percent-encoded byte, a compatibility form NFKC folds (fullwidth, "․", "…", and "⁇" or "℀", which hold a
 * path's first character), whitespace to fold, combining marks (NFC).
 * Most strings (dates, times, codes, plain titles) have none and skip the rules, which matters at 10 ms of CPU per request. Built
 * from a string, so this file holds no combining mark.
 */
const MAYBE_DIRTY = new RegExp(
  "[<>\\[&\\t\\r\\\\]|[\\u{300}-\\u{36f}\\u{2024}-\\u{2026}\\u{2047}-\\u{2049}\\u{2100}\\u{2101}\\u{2105}\\u{2106}\\u{3002}\\u{fe16}\\u{fe50}-\\u{fe6f}\\u{ff00}-\\u{ffef}]|[a-z]:|www\\.|//|\\.[^\\s./?#]*[/?#]|%[0-9a-f]{2}| {2}|^\\s|\\s$|\\n{3}",
  "iu",
);
const NAMED: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const ENTITY = /&(?:([a-z]+)|#([0-9]{1,7})|#x([0-9a-f]{1,6}));/gi;
const NOT_IN_ADDRESS = "[^\\s<>()[\\]\"'`]";
/** An address that starts with `www.` and a name, or `//` and a name; one with a scheme, or a name with a path, is `pathless`'s. */
const ADDRESS = new RegExp(
  `\\bwww\\.${NOT_IN_ADDRESS}+|` +
    `(?<![\\p{L}\\p{N}_./:-])//(?:[a-z0-9-]+\\.)+[a-z]{2,24}(?::[0-9]{1,5})?(?:[/?#]${NOT_IN_ADDRESS}*)?`,
  "giu",
);
/**
 * An IPv6 host with a path after it: a word ends at a bracket, so no other rule sees that the two belong together. A word that is
 * a university page is found first, with the ones in its query, which stay as the rest of it does.
 */
const IPV6_WITH_PATH = new RegExp(
  `(?<!${NOT_IN_ADDRESS})https://(?:[a-z0-9-]+\\.)*uni-tuebingen\\.de(?::[0-9]{0,5})?[/?#]${NOT_IN_ADDRESS}*(?:\\[${NOT_IN_ADDRESS}*\\]${NOT_IN_ADDRESS}*)*|` +
    `(\\[([0-9a-f:.]+)\\])(?::[0-9]{0,5})?[/?#\\\\]${NOT_IN_ADDRESS}*`,
  "gi",
);
/** A word as an agent could take it for an address: up to whitespace, brackets or quotes. */
const WORD = new RegExp(`${NOT_IN_ADDRESS}+`, "gu");
/** A host as WHATWG's parser reads a name: letters and digits of any script, marks, `-`, `_` and dots. */
const HOST = /[\p{L}\p{N}\p{M}_.-]+/gu;
/** What starts a path, query or fragment after a host (a port may come first); a backslash is a slash to a URL parser. */
const AFTER_HOST = /^(?::[0-9]{0,5})?[/?#\\]/;
/** IDNA's other full stops; NFKC folds the fullwidth one, and the halfwidth ideographic one to this. */
const IDEOGRAPHIC_STOP = /\u3002/g;
/** A full stop as a URL parser may read one, after NFKC too: most words have none and skip the host search. */
const ANY_STOP = /[.\u2024-\u2026\u3002\ufe52\uff0e\uff61]/;
const IPV4_PART = /^(?:0x[0-9a-f]*|[0-9]+)$/i;
/**
 * A line some word of which could hold a path: with a character that starts one, or that NFKC or percent-decoding turns into one
 * (the test derives the list from Unicode). Most lines of a page have none, and reading each of their words as a URL parser does
 * cost more than all the other rules together.
 */
const LINE_WITH_PATH =
  /^.*[/?#\\%\u2047-\u2049\u2100\u2101\u2105\u2106\ufe16\ufe56\ufe5f\ufe68\ufe6a\uff03\uff05\uff0f\uff1f\uff3c].*$/gm;
/** A percent-encoded byte, which a URL parser decodes in a host. */
const PERCENT = /%[0-9a-f]{2}/i;
const PERCENT_RUN = /(?:%[0-9a-f]{2})+/gi;

const SENTENCE_ENDS = ".,;:!?";

/** The run of `chars` that ends `text`, read from the end: an expression would try every such run before it. */
function tail(text: string, chars: string): string {
  let at = text.length;
  while (at > 0 && chars.includes(text.charAt(at - 1))) at--;
  return text.slice(at);
}
const withoutDots = (name: string): string => name.slice(0, name.length - tail(name, ".").length);

/** Where an address with a scheme starts in `word`, `_https://` and `1https://` too; -1 without one. Read back from each `://`, as `tail` is. */
function schemeStart(word: string): number {
  for (let at = word.indexOf("://"); at >= 0; at = word.indexOf("://", at + 1)) {
    const run = tail(word.slice(0, at), SCHEME_CHARS);
    const letter = run.search(/[a-z]/i);
    if (letter >= 0) return at - run.length + letter;
  }
  return -1;
}

/** Named and numeric entities decoded until none is left (`&amp;lt;` is `<`); a few rounds at most. */
function decodeEntities(text: string): string {
  let out = text;
  for (let round = 0; round < 4 && out.includes("&"); round++) {
    const before = out;
    out = out.replace(
      ENTITY,
      (whole, name: string | undefined, decimal: string | undefined, hex: string | undefined) => {
        if (name !== undefined) return NAMED[name.toLowerCase()] ?? whole;
        const code = decimal !== undefined ? parseInt(decimal, 10) : parseInt(hex ?? "", 16);
        return code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff) ? String.fromCodePoint(code) : "";
      },
    );
    if (out === before) break;
  }
  return out;
}

/**
 * Percent-encoded bytes decoded as a URL parser decodes a host (`evil%2Edev` is `evil.dev`, `%E3%80%82` is `。`), again until
 * none is left (`%252E` is `.`); a few rounds at most. A run that isn't UTF-8 decodes only its ASCII bytes.
 */
function decodePercent(word: string): string {
  let out = word;
  for (let round = 0; round < 4 && PERCENT.test(out); round++) {
    const before = out;
    out = out.replace(PERCENT_RUN, (run) => {
      try {
        return decodeURIComponent(run);
      } catch {
        return run.replace(/%[0-7][0-9a-f]/gi, (byte) => String.fromCharCode(parseInt(byte.slice(1), 16)));
      }
    });
    if (out === before) break;
  }
  return out;
}

/**
 * A whole address only for the university's HTTPS pages; elsewhere the host; other schemes nothing. An authority with user info or
 * a backslash is nothing: a URL parser reads `https://evil.dev\a.uni-tuebingen.de/` as a page on `evil.dev`.
 */
function address(url: string): string {
  const parsed = parseUrl(/^www\./i.test(url) ? `https://${url}` : url);
  if (
    !parsed ||
    (parsed.scheme !== "https" && parsed.scheme !== "http") ||
    parsed.host === "" ||
    /[@\\]/.test(parsed.authority)
  )
    return "";
  const university =
    parsed.scheme === "https" && DNS_NAME.test(parsed.host) && UNIVERSITY.test(parsed.host) && !hasInvisible(url);
  return university ? url : parsed.host;
}

/** An address found inside a word, through `address`; a sentence's full stop after it stays. */
function inWord(found: string): string {
  const trail = tail(found, SENTENCE_ENDS);
  return address(found.slice(0, found.length - trail.length)) + trail;
}

/** What `ADDRESS` found as an agent may get it: through `address` with `www.`, else only the name before any path. */
function reduced(found: string): string {
  const trail = tail(found, SENTENCE_ENDS);
  const name = found.slice(0, found.length - trail.length);
  return (/^www\./i.test(name) ? address(name) : (/^\/*([^/?#:]+)/.exec(name)?.[1] ?? "")) + trail;
}

/**
 * A host a fetch would go to: a name whose last label (a trailing dot aside) starts with a letter and has two characters or more,
 * of any script or punycode, or four numbers (IPv4 in any spelling). "z.B", "3.2" and "18.11" are text.
 */
function isHost(name: string): boolean {
  const labels = withoutDots(name).split(".");
  if (labels.length === 4 && labels.every((label) => IPV4_PART.test(label))) return true;
  return labels.length >= 2 && /^\p{L}[\p{L}\p{N}\p{M}-]+$/u.test(labels[labels.length - 1] ?? "");
}

/**
 * A word with a host and a path after it, cut after the host: `evil。dev/c?d=` is `evil.dev`, `Ordner/evil.dev/c` is
 * `Ordner/evil.dev`. Read as a URL parser reads it (NFKC, IDNA's full stops); a word without such a host stays as written, so
 * "Kap. 3.2/3.3", "R²" and "Abgabe 18.11./19.11." are untouched. A scheme inside the word goes through `address` from there on, so
 * a university page stays whole, with an address in its query too, and `_https://evil.dev/c` is `_evil.dev`; after a host with a path
 * it belongs to that path, and what comes before it is read as `continued`: a `?` there starts a query and ends no sentence.
 */
function pathless(whole: string, continued = false): string {
  const page = schemeStart(whole);
  if (page >= 0) {
    const before = whole.slice(0, page);
    const cut = pathless(before, true);
    return cut === before ? before + inWord(whole.slice(page)) : cut;
  }
  if (!ANY_STOP.test(whole) && !PERCENT.test(whole)) return whole;
  const word = whole.replace(ADDRESS, reduced);
  const decoded = decodePercent(word);
  const read = nfkc(decoded).replace(IDEOGRAPHIC_STOP, ".");
  const trail = continued ? "" : tail(read, SENTENCE_ENDS);
  const body = read.slice(0, read.length - trail.length);
  for (const host of body.matchAll(HOST)) {
    const end = host.index + host[0].length;
    if (!host[0].includes(".") || !AFTER_HOST.test(body.slice(end)) || !isHost(host[0])) continue;
    // What came before the host in a decoded word is left out: decoding may have made markup or invisible characters of it.
    return (decoded === word ? body.slice(0, host.index) : "") + withoutDots(host[0]) + trail;
  }
  return word;
}

export function cleanAgentText(text: string): string {
  // The ellipsis core's `truncate` ends a cut text with joins nothing after it, so it alone doesn't make a clean text dirty: the
  // snapshot's chapter titles are cut to 60 characters, and cleaning each of a module's 200 in full cost 3 ms.
  const head = text.endsWith("…") ? text.slice(0, -1) : text;
  if (!MAYBE_DIRTY.test(head) && !hasInvisible(head)) return text;
  let out = cleanText(decodeEntities(text));
  out = out.replace(/^[ \t]{0,3}\[[^\]\n]+\]:[ \t]*\S.*$/gm, "");
  out = tags(links(wikiImages(images(out)), address));
  out = out.replace(/\b(?:obsidian|javascript|vbscript):\S*|\bfile:\/\/\S*|\bdata:[a-z]+\/\S*/gi, "");
  out = out.replace(IPV6_WITH_PATH, (found, host: string | undefined, name = "") =>
    // "[10:15:00]/Raum" is a time.
    host !== undefined && (name.includes("::") || name.split(":").length > 6) ? host : found,
  );
  out = out.replace(LINE_WITH_PATH, (line) => line.replace(WORD, (word) => pathless(word)));
  return out
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const NAME_CHARS = 120;
/** The name of a deck or module in a sentence: cut before the rules, which cost by the character, and after, since NFKC can make it longer. */
export const agentName = (name: string): string => truncate(cleanAgentText(truncate(name, 4 * NAME_CHARS)), NAME_CHARS);

/** A link an agent may follow: HTTPS on the university's or the student council's hosts, no user info, backslash or invisible character. */
const safeLink = (value: string): string | undefined =>
  isAllowedLink(value, SOURCE_LINK_DOMAINS) && !/[@\s"<>\\]/.test(value) && !hasInvisible(value) ? value : undefined;

/** Every string in `value` cleaned, `link` fields kept only as `safeLink`s; numbers, booleans and structure unchanged. */
export function cleanJson<T>(value: T): T {
  if (typeof value === "string") return cleanAgentText(value) as T;
  if (Array.isArray(value)) return value.map((item: unknown) => cleanJson(item)) as T;
  if (typeof value !== "object" || value === null) return value;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === "link" && typeof item === "string") {
      const link = safeLink(item);
      if (link !== undefined) out[key] = link;
    } else out[key] = cleanJson(item);
  }
  return out as T;
}
