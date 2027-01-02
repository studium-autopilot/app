/**
 * The PDF reader's own process (Electron's `utilityProcess`, started by `main/files/pdfText.ts`): reads the PDF at each path it is
 * sent and answers with its page texts. It has no window, no bridge and none of the main process's secrets; a PDF that crashes or
 * hangs it takes this process alone.
 */
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { pdfPageTexts } from "./extract";

/** Larger PDFs count as unreadable, as they don't fit the reader's memory; the sync itself loads files up to 50 MB. */
const PDF_MAX_BYTES = 200_000_000;

const engine = new WebAssembly.Module(readFileSync(join(__dirname, "pdfium.wasm")));

async function read(path: string): Promise<string[] | null> {
  try {
    return statSync(path).size > PDF_MAX_BYTES ? null : await pdfPageTexts(engine, readFileSync(path));
  } catch {
    return null;
  }
}

process.parentPort.on("message", ({ data }) => {
  void read(data as string).then((texts) => process.parentPort.postMessage(texts));
});
