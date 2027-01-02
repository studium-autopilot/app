import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, it } from "vitest";
import { pdfPageTexts } from "./extract";

const engine = new WebAssembly.Module(
  readFileSync(createRequire(import.meta.url).resolve("@hyzyla/pdfium/pdfium.wasm")),
);

/** An invented PDF with one line of text per page ("" for none); `trailer` adds to its trailer. */
function pdf(lines: readonly string[], trailer = ""): Uint8Array {
  const kids = lines.map((_, index) => `${4 + index * 2} 0 R`).join(" ");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${kids}] /Count ${lines.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    ...lines.flatMap((line, index) => {
      const content = line && `BT /F1 12 Tf 50 700 Td (${line}) Tj ET`;
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + index * 2} 0 R >>`,
        `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      ];
    }),
  ];
  const body = objects.map((object, index) => `${index + 1} 0 obj\n${object}\nendobj\n`).join("");
  return Buffer.from(`%PDF-1.4\n${body}trailer\n<< /Root 1 0 R ${trailer} >>\n%%EOF\n`, "latin1");
}

it("gives each page's text in order, empty for a page without any", async () => {
  expect(await pdfPageTexts(engine, pdf(["Die Quittenmarmelade", "", "Erlöse"]))).toEqual([
    "Die Quittenmarmelade",
    "",
    "Erlöse",
  ]);
});

it("gives null for a file that isn't a PDF, a damaged one and one with a password, and reads the next one", async () => {
  const key = "00".repeat(32);
  const locked = `/ID [<00> <00>] /Encrypt << /Filter /Standard /V 1 /R 2 /P -4 /O <${key}> /U <${key}> >>`;
  for (const bytes of [Buffer.from("kein PDF"), pdf(["Text"]).slice(0, 60), pdf(["Text"], locked)])
    expect(await pdfPageTexts(engine, bytes)).toBeNull();
  expect(await pdfPageTexts(engine, pdf(["Text"]))).toEqual(["Text"]);
});
