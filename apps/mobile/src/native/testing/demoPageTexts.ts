/**
 * Test support, imported only by tests: page texts of the demo PDFs, standing in for the native PDFKit module. The demo writer
 * (packages/demo/src/documents/pdf.ts) emits one uncompressed content stream per page with `(…) Tj` strings, so reading those
 * strings per stream gives each page's text. Anything else is "unavailable", as for a PDF without a text layer.
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import type { PageTexts } from "@studium-autopilot/uni";

function unescape(literal: string): string {
  return literal.replace(/\\([()\\])/g, "$1");
}

/** `uri` maps the sync's paths as the app's file system does (`files.uri`), so the folder in use is read. */
export function demoPageTexts(uri: (path: string) => string): PageTexts {
  return async (path) => {
    let bytes: Buffer;
    try {
      bytes = await readFile(fileURLToPath(uri(path)));
    } catch {
      return "unavailable";
    }
    const text = bytes.toString("latin1");
    if (!text.startsWith("%PDF")) return "unavailable";
    const pages: string[] = [];
    for (const stream of text.matchAll(/stream\n([\s\S]*?)\nendstream/g)) {
      const body = stream[1] ?? "";
      if (!body.includes(" Tj")) continue;
      pages.push([...body.matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)].map((m) => unescape(m[1] ?? "")).join("\n"));
    }
    return pages.length ? pages : "unavailable";
  };
}
