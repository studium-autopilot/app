/**
 * A minimal PDF 1.4 writer: one page per entry, a heading and text lines in Helvetica with WinAnsiEncoding. The text is real
 * page text, so the app's native PDF text module and its page diff work on demo files. The output depends only on the input
 * (no dates, no ids), so a demo file keeps its SHA-256 across runs and days.
 */
import { binaryBytes } from "./bytes";

export interface PdfPage {
  heading: string;
  lines: readonly string[];
}

export interface PdfOptions {
  /** Slides are landscape A4, sheets portrait. */
  landscape: boolean;
  /** Small grey line at the top of every page, e.g. "S100 Mathematische Methoden". */
  header: string;
}

/** Characters outside Latin-1 that WinAnsiEncoding has. Anything else throws: a demo file must not show "?" for a symbol. */
const WIN_ANSI: Readonly<Record<string, number>> = {
  "€": 0x80,
  "‚": 0x82,
  "„": 0x84,
  "…": 0x85,
  "‘": 0x91,
  "’": 0x92,
  "“": 0x93,
  "”": 0x94,
  "•": 0x95,
  "–": 0x96,
  "—": 0x97,
  "−": 0x96,
};

/** A PDF string literal in WinAnsi bytes (as a binary string), with ( ) \ escaped. */
function pdfString(text: string): string {
  let out = "(";
  for (const character of text) {
    const code = character.codePointAt(0) ?? 0x3f;
    const byte = WIN_ANSI[character] ?? ((code >= 0x20 && code < 0x7f) || (code >= 0xa0 && code <= 0xff) ? code : null);
    if (byte === null) throw new Error(`pdfDocument: no WinAnsi glyph for U+${code.toString(16).toUpperCase()}`);
    const ch = String.fromCharCode(byte);
    out += ch === "(" || ch === ")" || ch === "\\" ? `\\${ch}` : ch;
  }
  return `${out})`;
}

function contentStream(
  page: PdfPage,
  number: number,
  total: number,
  options: PdfOptions,
  width: number,
  height: number,
): string {
  const left = 56;
  const ops: string[] = [
    "0.45 g",
    `BT /F1 9 Tf ${left} ${height - 36} Td ${pdfString(options.header)} Tj ET`,
    `BT /F1 9 Tf ${width - 90} 28 Td ${pdfString(`Seite ${number} von ${total}`)} Tj ET`,
    "0 g",
    `BT /F2 ${options.landscape ? 24 : 16} Tf ${left} ${height - 90} Td ${pdfString(page.heading)} Tj ET`,
  ];
  if (page.lines.length) {
    const size = options.landscape ? 15 : 11;
    const leading = Math.round(size * 1.6);
    ops.push(`BT /F1 ${size} Tf ${leading} TL ${left} ${height - 90 - 2 * leading} Td`);
    page.lines.forEach((line, index) => ops.push(`${index ? "T* " : ""}${pdfString(line)} Tj`));
    ops.push("ET");
  }
  return ops.join("\n");
}

export function pdfDocument(pages: readonly PdfPage[], options: PdfOptions): Uint8Array {
  const [width, height] = options.landscape ? [842, 595] : [595, 842];
  const objects: string[] = [];
  const pageIds = pages.map((_, index) => 5 + index * 2);
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  pages.forEach((page, index) => {
    const id = 5 + index * 2;
    const stream = contentStream(page, index + 1, pages.length, options, width, height);
    objects[id] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${id + 1} 0 R >>`;
    objects[id + 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });

  let file = "%PDF-1.4\n%âãÏÓ\n";
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = file.length;
    file += `${id} 0 obj\n${objects[id] ?? "null"}\nendobj\n`;
  }
  const xref = file.length;
  file += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) file += `${String(offsets[id] ?? 0).padStart(10, "0")} 00000 n \n`;
  file += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return binaryBytes(file);
}
