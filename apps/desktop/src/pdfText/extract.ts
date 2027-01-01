/**
 * The text of each page of a PDF, as the phones' modules give it (`PageTexts.kt`, `DocumentFilesModule.swift`): one string per page
 * in order, "" for a page without text (a scan), null for a file that is damaged, needs a password or isn't a PDF. The engine is
 * PDFium, as on Android, here as WebAssembly: a hostile PDF that breaks it stays inside the instance's own memory, which has no
 * way to the disk, the network or this process. Each PDF gets a fresh instance, so nothing of one reaches the next.
 */
import { PDFiumLibrary } from "@hyzyla/pdfium";

/**
 * The largest heap PDFium may ask for, the file included; past it its allocation fails and the PDF counts as unreadable. It limits
 * the request, not the heap: PDFium's own growth reserves up to 20 % more, at most 96 MiB, so the heap ends at 608 MiB at most.
 */
export const PDF_MAX_HEAP_BYTES = 512 * 1024 * 1024;
/** The most text one PDF may give, about ten times a 3,000-page book's: a small file can unpack to far more. */
export const PDF_MAX_CHARS = 50_000_000;

const LIGATURE = /[\uFB00-\uFB06]/g;

/**
 * As `PageTexts.kt#clean`: PDFium writes a hyphen it takes for a line-end break as U+0002 (or U+FFFE), given back as "-" and a line
 * break so the page diff joins the word, and a ligature glyph is spelt as its letters.
 */
export const cleanPageText = (text: string): string =>
  text
    .replaceAll("\u0002", "-\n")
    .replaceAll("\uFFFE", "-\n")
    .replace(LIGATURE, (ligature) => ligature.normalize("NFKC"));

/** PDFium's imports with the heap's growth refused past `PDF_MAX_HEAP_BYTES` (its own limit is 2 GB). */
function capped(imports: WebAssembly.Imports): WebAssembly.Imports {
  const env = imports["env"] ?? {};
  const grow = env["emscripten_resize_heap"] as (bytes: number) => boolean;
  return {
    ...imports,
    env: { ...env, emscripten_resize_heap: (bytes: number) => bytes >>> 0 <= PDF_MAX_HEAP_BYTES && grow(bytes) },
  };
}

export async function pdfPageTexts(engine: WebAssembly.Module, pdf: Uint8Array): Promise<string[] | null> {
  try {
    const library = await PDFiumLibrary.init({
      instantiateWasm: (imports, done) => done(new WebAssembly.Instance(engine, capped(imports)), engine),
    });
    const document = await library.loadDocument(pdf);
    const texts: string[] = [];
    let chars = 0;
    for (let index = 0; index < document.getPageCount(); index++) {
      const page = document.getPage(index);
      const text = cleanPageText(page.getText());
      page.close();
      chars += text.length;
      if (chars > PDF_MAX_CHARS) return null;
      texts.push(text);
    }
    return texts;
  } catch {
    return null;
  }
}
