/**
 * `search_documents` and `read_document` (docs/connector.md › Document text): the text of the student's downloaded ILIAS documents,
 * from the pack the app uploaded. Offered only to a link that stored one (`tools/registry.ts`). A search opens the directory and at
 * most four shards of the word index, a read the directory and at most two parts, so neither inflates more than about 100 KB
 * (CPU, docs). Everything they answer is cleaned as any result (`personal` rows go through `cleanJson`): page text is ILIAS's.
 */
import type { ModuleCode } from "@studium-autopilot/core";
import { instant } from "../format";
import { cleanJson } from "../sanitize";
import { resolveAmong, resolveModules, type Known, type ModuleFilter } from "../tools/modules";
import { fitList, MAX_RESULT_BYTES, size, toolError, type Json } from "../tools/result";
import { A, B, I, O, output, S } from "../tools/rows";
import type { TextContext, ToolDefinition } from "../tools/types";
import { FIELD_TEXT } from "../text";
import type { OpenTextPack } from "./readTextPack";
import type { DirectoryDocument } from "./textDirectory";
import { TEXT_ERRORS, TEXT_FIELD_TEXT, TEXT_NEXT, TEXT_TOOL_TEXT } from "./toolText";

/** A search names at most this many documents, each with at most this many pages. */
const MAX_HITS = 20;
const PAGES_PER_HIT = 10;
/** Page text per answer before the byte cap: escaping in JSON adds a little, and the rest of the answer some more. */
const READ_CHARS = 18_000;

/** When the pack was built on the device and stored here. */
const asOf = (pack: OpenTextPack) => ({
  source: "document text",
  built: instant(pack.directory.built),
  uploaded: instant(pack.uploaded),
});

const textResult = (pack: OpenTextPack, body: Json): Json => ({ as_of: asOf(pack), ...cleanJson(body) });

const documentRow = (document: DirectoryDocument) => ({
  document: document.id,
  title: document.title,
  ...(document.module !== null ? { module: document.module } : {}),
  path: document.path,
  pages: document.pages,
  ...(document.changed !== null ? { changed: document.changed } : {}),
});

/**
 * `module` among the pack's own codes first (no snapshot opened); a name or a code the pack doesn't have is looked up in the
 * snapshot's catalog, as every other tool does.
 */
async function moduleFilter(words: readonly string[], pack: OpenTextPack, context: TextContext): Promise<ModuleFilter> {
  if (!words.length) return { ok: true, codes: null };
  const codes = [
    ...new Set(
      pack.directory.documents.flatMap((document) => (document.module !== null ? [document.module as ModuleCode] : [])),
    ),
  ];
  const own: Known[] = codes.map((code) => ({ code, name: code, own: true }));
  const quick = resolveAmong(words, own);
  if (quick.ok) return quick;
  const load = await context.snapshot();
  return load.kind === "ok" ? resolveModules(words, load.record.snapshot) : quick;
}

const inModules = (codes: ReadonlySet<ModuleCode> | null) => (document: DirectoryDocument) =>
  codes === null || (document.module !== null && codes.has(document.module as ModuleCode));

export const searchDocuments: ToolDefinition = {
  name: "search_documents",
  ...TEXT_TOOL_TEXT.search_documents,
  personal: true,
  texts: true,
  params: {
    query: { kind: "text", optional: true, maxBytes: 200, description: TEXT_FIELD_TEXT.query },
    module: { kind: "module", description: FIELD_TEXT.module },
  },
  outputSchema: output(
    { as_of: O, documents: A, results: A, words: A, not_found: A, ignored: O, left_out: I, truncated: B, next: S },
    ["as_of"],
  ),
  async run(args, context) {
    const { pack } = context;
    const filter = await moduleFilter(args.modules("module"), pack, context);
    if (!filter.ok) return filter;
    const keep = inModules(filter.codes);
    const query = args.text("query");
    const left = pack.directory.left;
    // A bare left_out count was read as "not shown" or not at all: next says what it means, after any other hint.
    const nextOf = (first: string | null) =>
      [first, left > 0 ? TEXT_NEXT.leftOut(left) : null].filter((part) => part !== null).join(" ");
    const leftOut = left > 0 ? { left_out: left } : {};
    const tail = (first: string | null) => {
      const next = nextOf(first);
      return { ...leftOut, ...(next ? { next } : {}) };
    };
    if (query.trim() === "") {
      const value = textResult(pack, {
        documents: pack.directory.documents.filter(keep).map(documentRow),
        ...tail(null),
      });
      return { ok: true, value: fitList(value, "documents", () => nextOf(TEXT_NEXT.list)) };
    }
    const found = await pack.search(query, null);
    if (found.kind === "unreadable") return { ok: false, error: toolError("not_available", TEXT_ERRORS.unreadable) };
    const ignored = {
      ...(found.ignored.common.length ? { common: found.ignored.common } : {}),
      ...(found.ignored.short.length ? { short: found.ignored.short } : {}),
      ...(found.ignored.more.length ? { beyond_limit: found.ignored.more } : {}),
    };
    if (found.terms.length === 0)
      return {
        ok: false,
        error: toolError("invalid_argument", TEXT_ERRORS.noWords([...found.ignored.common, ...found.ignored.short])),
      };
    const hits = found.hits.filter((hit) => keep(hit.document));
    const shown = (term: { term: string; prefix: boolean }) => (term.prefix ? `${term.term}…` : term.term);
    const notFound = found.unmatched.map(shown);
    const results = hits.slice(0, MAX_HITS).map((hit) => ({
      ...documentRow(hit.document),
      matched: `${hit.matched} of ${found.terms.length}`,
      ...(hit.inTitle ? { in_title: true } : {}),
      on_pages: hit.pages.slice(0, PAGES_PER_HIT),
    }));
    const value = textResult(pack, {
      words: found.terms.map(shown),
      ...(notFound.length ? { not_found: notFound } : {}),
      ...(Object.keys(ignored).length ? { ignored } : {}),
      results,
      ...(hits.length > MAX_HITS ? { truncated: true } : {}),
      ...tail(hits.length > MAX_HITS ? TEXT_NEXT.more : notFound.length ? TEXT_NEXT.notFound : null),
    });
    return { ok: true, value: fitList(value, "results", () => nextOf(TEXT_NEXT.more)) };
  },
};

export const readDocument: ToolDefinition = {
  name: "read_document",
  ...TEXT_TOOL_TEXT.read_document,
  personal: true,
  texts: true,
  params: {
    document: { kind: "text", maxBytes: 100, description: TEXT_FIELD_TEXT.document },
    from_page: { kind: "integer", min: 1, max: 9_999, fallback: 1, description: TEXT_FIELD_TEXT.fromPage },
  },
  outputSchema: output({ as_of: O, document: S, title: S, module: S, path: S, pages: I, text: A, next_page: I }, [
    "as_of",
    "document",
    "text",
  ]),
  async run(args, { pack }) {
    const id = args.text("document").trim();
    const document = pack.directory.documents.find((candidate) => candidate.id === id);
    if (!document) return { ok: false, error: toolError("invalid_argument", TEXT_ERRORS.unknownDocument(id)) };
    const from = args.integer("from_page");
    if (from > document.pages)
      return { ok: false, error: toolError("invalid_argument", TEXT_ERRORS.pastEnd(document.pages)) };
    const read = await pack.pages(document, from, READ_CHARS);
    if (read.kind === "unreadable") return { ok: false, error: toolError("not_available", TEXT_ERRORS.unreadable) };
    // Cleaned once; then pages go from the end until the answer fits, and the first stays, cut if it must.
    const row = cleanJson(documentRow(document));
    let pages = cleanJson({ pages: read.pages }).pages as { page: number; text: string }[];
    let next = read.next;
    const answer = (): Json => ({
      as_of: asOf(pack),
      ...row,
      text: pages,
      ...(next !== null ? { next_page: next } : {}),
    });
    while (pages.length > 1 && size(answer()) > MAX_RESULT_BYTES) {
      next = (pages[pages.length - 1] as { page: number }).page;
      pages = pages.slice(0, -1);
    }
    while (size(answer()) > MAX_RESULT_BYTES && (pages[0]?.text.length ?? 0) > 0) {
      const first = pages[0] as { page: number; text: string };
      pages = [{ page: first.page, text: `${first.text.slice(0, Math.floor(first.text.length * 0.8))}…` }];
      next = first.page + 1 <= document.pages ? first.page + 1 : null;
    }
    return { ok: true, value: answer() };
  },
};
