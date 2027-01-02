// The rows of the Windows app's PDF reader for scripts/licenses.mjs: its npm package and the PDFium inside it, whose version and
// text come from the package's own notices. The licences of PDFium's parts ship beside the app (`LICENSES.pdfium.md`).
import { readFileSync } from "node:fs";
import { join } from "node:path";

export function pdfReaderEntries(dir) {
  const notices = readFileSync(join(dir, "THIRD_PARTY_NOTICES.md"), "utf8");
  const text = notices.match(/^## PDFium\n+```text\n([\s\S]*?)\n```$/m)?.[1];
  const branch = notices.match(/^\| PDFium +\| \[chromium\/(\d+)\]/m)?.[1];
  if (!text || !branch) throw new Error("@hyzyla/pdfium: PDFium's licence or version isn't in its notices");
  const { name, version, license } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
  return [
    { name, version, license, text: readFileSync(join(dir, "LICENSE.md"), "utf8") },
    { name: "PDFium", version: branch, license: "BSD-3-Clause AND Apache-2.0", text },
  ];
}
