/**
 * `get_document` (docs/connector.md › Files): a document's file from the student's device, for what its text leaves out. The text
 * pack's directory names the document and its pages, so an unknown id or a page past the end is refused before any device is
 * asked. The file goes as MCP's embedded resource (an image as image content) beside a small text part and `structuredContent`
 * that name it; only the file is exempt from the byte cap (`tools/result.ts`). Whatever keeps the file away is a result with the
 * reason and what to do (`fileText.ts`): never an empty answer, and never the document's ILIAS address in the file's place.
 */
import { truncate } from "@studium-autopilot/core";
import { instant } from "../format";
import { cleanJson } from "../sanitize";
import { toolError, type ToolOutcome } from "../tools/result";
import { I, O, output, S } from "../tools/rows";
import type { FileContext, ToolDefinition } from "../tools/types";
import { TEXT_ERRORS } from "../text/toolText";
import type { DirectoryDocument } from "../text/textDirectory";
import type { FileFetch } from "./fileAccess";
import { FILE_ERRORS, FILE_FIELD_TEXT, FILE_TOOL_TEXT, notAnswered, withMeanwhile } from "./fileText";
import { MAX_PAGE, pagesText, type PageRange } from "./requestBlob";

const PAGES = /^\s*(\d{1,4})\s*(?:[-–]\s*(\d{1,4})\s*)?$/;

/**
 * Each text the answer names, cut once cleaned: cleaning can make one character many (NFKC, `sanitize.ts`), so only a cut after it
 * holds. Five of 600 characters, at most 6 bytes each in JSON, stay under 18,000 bytes beside the numbers, within
 * `MAX_RESULT_BYTES`; the directory's titles and paths are far shorter.
 */
const TEXT_CHARS = 600;
const cleanCut = (texts: Record<string, string>): Record<string, string> =>
  Object.fromEntries(Object.entries(cleanJson(texts)).map(([key, text]) => [key, truncate(text, TEXT_CHARS)]));

/** `5-7` or `5` as a range, null for none, or `bad`. */
export function readPages(text: string): PageRange | null | "bad" {
  if (text.trim() === "") return null;
  const match = PAGES.exec(text);
  if (!match) return "bad";
  const first = Number(match[1]);
  const last = match[2] === undefined ? first : Number(match[2]);
  return first >= 1 && first <= last && last <= MAX_PAGE ? [first, last] : "bad";
}

const uriOf = (id: string, pages: PageRange | null) =>
  `studium-autopilot://document/${encodeURIComponent(id)}${pages === null ? "" : `?pages=${pagesText(pages)}`}`;

/** Why the file didn't come and what to do, and whether read_document has the document's text meanwhile (`text_available`). */
function refusal(fetched: Exclude<FileFetch, { kind: "file" }>, textAvailable: boolean): ToolOutcome {
  const fail = (
    code: Parameters<typeof toolError>[0],
    text: { message: string; hint: string },
    reason: string,
    extra: { retry_after?: number } = {},
  ) =>
    ({
      ok: false,
      error: toolError(code, withMeanwhile(text, textAvailable), { ...extra, reason, text_available: textAvailable }),
    }) as const;
  switch (fetched.kind) {
    case "unavailable":
      return fail("not_available", FILE_ERRORS.unavailable(fetched.reason), fetched.reason);
    case "no_answer": {
      const { reason, text } = notAnswered(fetched.device, fetched.woken);
      return fail("not_available", text, reason);
    }
    case "unconfirmed":
      return fail("not_available", FILE_ERRORS.unconfirmed, "unconfirmed");
    case "limited":
      return fail("rate_limited", FILE_ERRORS.limited(fetched.retryAfter), "limited", {
        retry_after: fetched.retryAfter,
      });
    case "busy":
      return fail("upstream_unavailable", FILE_ERRORS.busy, "busy");
    case "unreadable":
      return fail("not_available", FILE_ERRORS.unreadable, "unreadable");
    case "ended":
      return fail("not_available", FILE_ERRORS.ended, "ended");
  }
}

function answer(
  document: DirectoryDocument,
  pages: PageRange | null,
  fetched: Extract<FileFetch, { kind: "file" }>,
): ToolOutcome {
  const { about } = fetched;
  const value = {
    as_of: { source: "student's device", sent: instant(fetched.storedAt) },
    ...cleanCut({
      document: document.id,
      title: document.title,
      ...(document.module !== null ? { module: document.module } : {}),
      path: document.path,
      name: about.name,
    }),
    type: about.type,
    bytes: about.bytes,
    ...(about.pages !== null ? { pages: about.pages } : {}),
    ...(pages !== null ? { range: pagesText(pages) } : {}),
  };
  return {
    ok: true,
    value,
    file: { mark: fetched.mark, uri: uriOf(document.id, pages), mimeType: about.type, base64: fetched.base64 },
  };
}

export const getDocument: ToolDefinition = {
  name: "get_document",
  ...FILE_TOOL_TEXT,
  personal: true,
  texts: true,
  files: true,
  params: {
    document: { kind: "text", maxBytes: 100, description: FILE_FIELD_TEXT.document },
    pages: { kind: "text", optional: true, maxBytes: 20, description: FILE_FIELD_TEXT.pages },
  },
  outputSchema: output(
    { as_of: O, document: S, title: S, module: S, path: S, name: S, type: S, bytes: I, pages: I, range: S },
    ["as_of", "document", "name", "type", "bytes"],
  ),
  async run(args, context: FileContext) {
    const id = args.text("document").trim();
    const document = context.pack.directory.documents.find((candidate) => candidate.id === id);
    if (!document) return { ok: false, error: toolError("invalid_argument", TEXT_ERRORS.unknownDocument(id)) };
    const pages = readPages(args.text("pages"));
    if (pages === "bad")
      return { ok: false, error: toolError("invalid_argument", FILE_ERRORS.badPages(args.text("pages"))) };
    if (pages !== null && pages[1] > document.pages)
      return { ok: false, error: toolError("invalid_argument", FILE_ERRORS.pastEnd(document.pages)) };
    const fetched = await context.file.fetch({ document: id, pages });
    return fetched.kind === "file" ? answer(document, pages, fetched) : refusal(fetched, document.parts.length > 0);
  },
};
