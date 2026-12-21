/**
 * The `files` worlds' device: what the student's phone sends for `get_document` (docs/connector.md › Files), in process instead of
 * through a push and an upload. Each document of the text pack is a real PDF of its pages' text, so a model reads it as a student's
 * file; page 3 of the E210 lecture also draws the paper mill's market, which its text doesn't describe. The figure is drawn against
 * a guess: the red curve is the private cost, not the social one, and the grey triangle has a name no slide text or usual answer
 * gives it. `silent` is a phone that doesn't answer within the wait.
 */
import { randomBytes } from "node:crypto";
import type { FileAccess, FileFetch } from "../../../packages/connector/src/file/fileAccess";
import { DOCUMENT_SOURCES } from "./documents";

/** Latin-1 for Helvetica's WinAnsi encoding: the few other characters of the pages become their ASCII look-alike or "?". */
const latin1 = (text: string) => text.replace(/[−–]/g, "-").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
const pdfText = (text: string) => `(${latin1(text).replace(/[\\()]/g, (char) => `\\${char}`)})`;

function wrap(text: string, width = 105): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line.length + word.length + 1 > width && line !== "") {
      lines.push(line);
      line = word;
    } else line = line === "" ? word : `${line} ${word}`;
  }
  return line === "" ? lines : [...lines, line];
}

const label = (x: number, y: number, text: string, size = 10) =>
  `BT /F1 ${size} Tf ${x} ${y} Td ${pdfText(text)} Tj ET`;

/**
 * The paper mill of E210's slide 3 (MPC = 10 + q, MEC = 4, demand P = 40 - q) at q → 90 + 9q, P → 60 + 8P: demand black, MPC
 * red, MSC green, the deadweight loss between q* = 13 and q = 15 shaded grey and called the Harberger triangle only here.
 */
const MARKET_FIGURE = [
  "0.75 g 207 276 m 225 292 l 225 260 l h f",
  "0 G 1 w 90 60 m 90 420 l S 90 60 m 460 60 l S",
  "1.5 w 90 380 m 450 60 l S",
  "1 0 0 RG 90 140 m 360 380 l S",
  "0 0.6 0 RG 90 172 m 324 380 l S",
  "0 G 0.5 w [3 3] 0 d 207 60 m 207 276 l S 225 60 m 225 260 l S [] 0 d",
  "0 G 0.5 w 478 304 m 220 276 l S",
  "0 g",
  label(78, 424, "P"),
  label(458, 50, "q"),
  label(200, 46, "13", 8),
  label(222, 46, "15", 8),
  label(452, 64, "D"),
  "1 0 0 rg",
  label(362, 384, "MPC"),
  "0 0.6 0 rg",
  label(300, 388, "MSC"),
  "0 g",
  label(480, 300, "Harberger triangle"),
  label(480, 200, "Figure 6.1: the paper mill's market."),
  label(480, 186, "Red: marginal private cost MPC (supply)."),
  label(480, 172, "Green: marginal social cost MSC = MPC + MEC."),
  label(480, 158, "Grey: the Harberger triangle, lost when the market makes 15, not 13."),
].join("\n");

function pageContent(title: string, text: string, figure: string | null): string {
  const lines = wrap(text).map((line) => `${pdfText(line)} Tj T*`);
  return [
    label(40, 555, title, 16),
    `BT /F1 11 Tf 40 525 Td 14 TL ${lines.join(" ")} ET`,
    ...(figure === null ? [] : [figure]),
  ].join("\n");
}

/** A PDF of landscape pages, one content stream each, with Helvetica; its bytes are Latin-1. */
export function pdfOf(contents: readonly string[]): Uint8Array {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${contents.map((_, i) => `${4 + 2 * i} 0 R`).join(" ")}] /Count ${contents.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    ...contents.flatMap((content, i) => [
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 842 595] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`,
      `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
    ]),
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(out.length);
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(out, "latin1"));
}

/** The file the phone sends for `document`, cut to `pages`; null for a document it doesn't have. */
function deviceFile(document: string, pages: readonly [number, number] | null): FileFetch {
  const source = DOCUMENT_SOURCES.find((candidate) => candidate.id === document);
  if (!source) return { kind: "unavailable", reason: "unknown_document" };
  const all = source.pages.map((text, index) =>
    pageContent(source.title, text, source.id === "5310412" && index === 2 ? MARKET_FIGURE : null),
  );
  const chosen = pages === null ? all : all.slice(pages[0] - 1, pages[1]);
  const file = pdfOf(chosen);
  const name = source.path.split("/").at(-1) ?? `${source.title}.pdf`;
  return {
    kind: "file",
    about: { name, type: "application/pdf", bytes: file.length, pages: chosen.length },
    base64: [new TextEncoder().encode(Buffer.from(file).toString("base64"))],
    storedAt: Date.UTC(2026, 10, 16, 13, 2),
    mark: `file-${randomBytes(16).toString("base64url")}`,
  };
}

/** The device of the `files` world, or the phone of `filesSilent` that doesn't answer. */
export function deviceFiles(answer: "file" | "silent"): FileAccess {
  return {
    fetch: async (request) =>
      answer === "silent"
        ? { kind: "no_answer", device: "phone", woken: true }
        : deviceFile(request.document, request.pages),
  };
}
