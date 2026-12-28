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
import { cleanText, hasInvisible, isAllowedLink, nfkc, SOURCE_LINK_DOMAINS } from "@studium-autopilot/core";
import { parseUrl } from "@studium-autopilot/uni";

const UNIVERSITY = /(^|\.)uni-tuebingen\.de$/;
/** A host as DNS spells it: ASCII labels between single dots. A university page is kept whole only on such a host. */
const DNS_NAME = /^[a-z0-9-]+(?:\.[a-z0-9-]+)*$/;
/** A scheme and `//` anywhere in a word: `_https://`, `1https://` aren't at a word boundary, so `ADDRESS` doesn't see them. */
const SCHEME_IN_WORD = /[a-z][a-z0-9+.-]*:\/\//i;
/**
 * What any rule below could change, besides core's invisible characters: markup characters and entities, a scheme, `www.`, `//`,
 * a dot with a path after it, a percent-encoded byte, a compatibility form NFKC folds (fullwidth, "․", "…"), whitespace to fold, combining marks (NFC).
 * Most strings (dates, times, codes, plain titles) have none and skip the rules, which matters at 10 ms of CPU per request. Built
 * from a string, so this file holds no combining mark.
 */
const MAYBE_DIRTY = new RegExp(
  "[<>\\[&\\t\\r\\\\]|[\\u{300}-\\u{36f}\\u{2024}-\\u{2026}\\u{3002}\\u{fe50}-\\u{fe6f}\\u{ff00}-\\u{ffef}]|[a-z]:|www\\.|//|\\.\\S*[/?#]|%[0-9a-f]{2}| {2}|^\\s|\\s$|\\n{3}",
  "iu",
);
const NAMED: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const ENTITY = /&(?:([a-z]+)|#([0-9]{1,7})|#x([0-9a-f]{1,6}));/gi;
const NOT_IN_ADDRESS = "[^\\s<>()[\\]\"'`]";
/** An address with a scheme (any), `www.` and a name, or `//` and a name; a name with a path and no scheme is `pathless`'s. */
const ADDRESS = new RegExp(
  `\\b[a-z][a-z0-9+.-]*://${NOT_IN_ADDRESS}+|\\bwww\\.${NOT_IN_ADDRESS}+|` +
    `(?<![\\p{L}\\p{N}_./-])//(?:[a-z0-9-]+\\.)+[a-z]{2,24}(?::[0-9]{1,5})?(?:[/?#]${NOT_IN_ADDRESS}*)?`,
  "giu",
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
  const trail = /[.,;:!?]+$/.exec(found)?.[0] ?? "";
  return address(found.slice(0, found.length - trail.length)) + trail;
}

/** An address as an agent may get it: through `address` with a scheme or `www.`, else only the name before any path. */
function reduced(found: string): string {
  if (/^(?:[a-z][a-z0-9+.-]*:\/\/|www\.)/i.test(found)) return address(found);
  return /^\/*([^/?#:]+)/.exec(found)?.[1] ?? "";
}

/**
 * A host a fetch would go to: a name whose last label (a trailing dot aside) starts with a letter and has two characters or more,
 * of any script or punycode, or four numbers (IPv4 in any spelling). "z.B", "3.2" and "18.11" are text.
 */
function isHost(name: string): boolean {
  const labels = name.replace(/\.+$/, "").split(".");
  if (labels.length === 4 && labels.every((label) => IPV4_PART.test(label))) return true;
  return labels.length >= 2 && /^\p{L}[\p{L}\p{N}\p{M}-]+$/u.test(labels[labels.length - 1] ?? "");
}

/**
 * A word with a host and a path after it, cut after the host: `evil。dev/c?d=` is `evil.dev`, `Ordner/evil.dev/c` is
 * `Ordner/evil.dev`. Read as a URL parser reads it (NFKC, IDNA's full stops); a word without such a host stays as written, so
 * "Kap. 3.2/3.3", "R²" and "Abgabe 18.11./19.11." are untouched. A scheme inside the word goes through `address` from there on, so
 * a university page the address rule kept whole stays whole and `_https://evil.dev/c` is `_evil.dev`.
 */
function pathless(word: string): string {
  const page = word.includes("://") ? word.search(SCHEME_IN_WORD) : -1;
  if (page >= 0) return pathless(word.slice(0, page)) + inWord(word.slice(page));
  if (!ANY_STOP.test(word) && !PERCENT.test(word)) return word;
  const decoded = decodePercent(word);
  const read = nfkc(decoded).replace(IDEOGRAPHIC_STOP, ".");
  const trail = /[.,;:!?]+$/.exec(read)?.[0] ?? "";
  const body = read.slice(0, read.length - trail.length);
  for (const host of body.matchAll(HOST)) {
    const end = host.index + host[0].length;
    if (!host[0].includes(".") || !AFTER_HOST.test(body.slice(end)) || !isHost(host[0])) continue;
    // What came before the host in a decoded word is left out: decoding may have made markup or invisible characters of it.
    return (decoded === word ? body.slice(0, host.index) : "") + host[0].replace(/\.+$/, "") + trail;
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
  out = out.replace(/!\[([^\]\n]*)\]\([^)\n]*\)/g, (_, alt: string) =>
    alt.trim() ? `[image: ${alt.trim()}]` : "[image]",
  );
  out = out.replace(/!\[\[([^\]\n]+)\]\]/g, (_, name: string) => `[image: ${name.split("|")[0]}]`);
  out = out.replace(/\[([^\]\n]+)\]\(\s*<?([^)\s>]*)>?[^)\n]*\)/g, (_, label: string, url: string) => {
    const kept = address(url);
    return kept ? `${label} (${kept})` : label;
  });
  // A tag starts with a letter: "0 < q < 1 and a > b" on a slide stays.
  out = out.replace(/<!--[\s\S]*?-->|<\/?[A-Za-z][^>\n]*>/g, " ");
  out = out.replace(/\b(?:obsidian|javascript|vbscript):\S*|\bfile:\/\/\S*|\bdata:[a-z]+\/\S*/gi, "");
  out = out.replace(ADDRESS, (found) => {
    // A sentence's full stop after an address belongs to the sentence.
    const trail = /[.,;:!?]+$/.exec(found)?.[0] ?? "";
    return reduced(found.slice(0, found.length - trail.length)) + trail;
  });
  out = out.replace(LINE_WITH_PATH, (line) => line.replace(WORD, pathless));
  return out
    .replace(/[ \t]+$/gm, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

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
