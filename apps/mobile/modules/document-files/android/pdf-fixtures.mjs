#!/usr/bin/env node
// Writes the PDFs `PageTextsTest.kt` reads, into src/androidTest/assets/pdf/, with the text each page holds (expected.json):
//
//   node apps/mobile/modules/document-files/android/pdf-fixtures.mjs     (from the repo's root)
//
// The demo's own PDFs (packages/demo's writer: B180's chapter III slides in both versions, an S100 sheet and tutorial slides),
// their page texts read back from the strings the writer put on each page. And two invented ones the demo has no case for: a
// word hyphenated at a line end, ligature glyphs and a page without text (a scan), and the same file locked by a password.
import { Buffer } from "node:buffer";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runnerImport } from "vite";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "../../../../..");
const out = join(here, "src/androidTest/assets/pdf");

/** WinAnsi's bytes 0x80–0x9F the demo writer uses; the rest is Latin-1. */
const WIN_ANSI = { 0x80: "€", 0x82: "‚", 0x84: "„", 0x85: "…", 0x91: "‘", 0x92: "’", 0x93: "“", 0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—" };

/** The text of each page: the writer's `(…) Tj` strings of each content stream, one line each. */
function writtenTexts(bytes) {
  const text = Buffer.from(bytes).toString("latin1");
  return [...text.matchAll(/stream\n([\s\S]*?)\nendstream/g)].map((stream) =>
    [...stream[1].matchAll(/\(((?:\\.|[^\\)])*)\)\s*Tj/g)]
      .map((m) => [...m[1].replace(/\\([()\\])/g, "$1")].map((c) => WIN_ANSI[c.charCodeAt(0)] ?? c).join(""))
      .join("\n"),
  );
}

async function demoFiles() {
  const { module } = await runnerImport(join(root, "packages/demo/src/ilias/coursesBasics.ts"), { root, configFile: false, logLevel: "error" });
  function* walk(node) {
    yield node;
    for (const child of [...(node.children ?? []), ...(node.blocks ?? []).flatMap((block) => block.items ?? [])]) yield* walk(child);
  }
  const find = (course, ref) => [...walk(course)].find((node) => node.ref === ref)?.file;
  const day = { year: 2026, month: 12, day: 6 };
  return {
    "b180-kapitel-3-v1.pdf": find(module.b180Course(day, "WiSe 2026/27", 1), 5310213),
    "b180-kapitel-3-v2.pdf": find(module.b180Course(day, "WiSe 2026/27", 2), 5310213),
    "s100-zusatzaufgaben.pdf": find(module.s100Tutorial(), 5310165),
    "s100-tutorium-folien.pdf": find(module.s100Tutorial(), 5310164),
  };
}

/** A PDF of raw content streams in Helvetica, whose codes 1 and 2 are the glyphs "fi" and "fl"; `encrypt` locks it. */
function invented(streams, encrypt) {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Kids [${streams.map((_, i) => `${4 + i * 2} 0 R`).join(" ")}] /Count ${streams.length} >>`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding << /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [1 /fi /fl] >> >>",
  ];
  streams.forEach((stream, i) => {
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + i * 2} 0 R >>`);
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  // A password the empty one doesn't open: the reader must refuse the file, whatever the key would have been.
  if (encrypt) objects.push(`<< /Filter /Standard /V 1 /R 2 /O <${"4f".repeat(32)}> /U <${"55".repeat(32)}> /P -4 >>`);
  let file = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets = objects.map((object, i) => {
    const at = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return at;
  });
  const xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}`;
  const lock = encrypt ? ` /Encrypt ${objects.length} 0 R /ID [<${"ab".repeat(16)}> <${"ab".repeat(16)}>]` : "";
  file += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R${lock} >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(file, "latin1");
}

const HYPHEN_PAGE = [
  "BT /F1 14 Tf 22 TL 56 760 Td",
  "(Das Verfah-) Tj",
  "T* (ren der Bilanzierung) Tj",
  "T* (Der \x01nanzplan und die \x02ussrechnung) Tj",
  "ET",
].join("\n");
const SCAN_PAGE = "0.6 g 56 300 480 400 re f";
const LAST_PAGE = "BT /F1 14 Tf 56 760 Td (Seite drei) Tj ET";
const INVENTED_TEXTS = ["Das Verfahren der Bilanzierung\nDer finanzplan und die flussrechnung", "", "Seite drei"];

mkdirSync(out, { recursive: true });
const expected = {};
for (const [name, file] of Object.entries(await demoFiles())) {
  if (!file) throw new Error(`${name}: not in the demo's courses`);
  const bytes = file.bytes();
  writeFileSync(join(out, name), bytes);
  expected[name] = writtenTexts(bytes);
}
writeFileSync(join(out, "invented.pdf"), invented([HYPHEN_PAGE, SCAN_PAGE, LAST_PAGE], false));
expected["invented.pdf"] = INVENTED_TEXTS;
writeFileSync(join(out, "locked.pdf"), invented([HYPHEN_PAGE, SCAN_PAGE, LAST_PAGE], true));
expected["locked.pdf"] = null;
writeFileSync(join(out, "expected.json"), `${JSON.stringify(expected, null, 1)}\n`);
