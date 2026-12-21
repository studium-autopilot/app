/**
 * Demo files: tiny real PDFs with text on every page, plus ZIP containers for the non-PDF cases. Bytes are built on first use
 * and kept, so listings (size, pages) and downloads agree.
 */
import { utf8Bytes } from "./bytes";
import { pdfDocument, type PdfPage } from "./pdf";
import { zipArchive, type ZipEntry } from "./zip";

/** Revision 2 has the second version of the B180 chapter III slides (pages 2–3 changed). */
export type DocumentRevision = 1 | 2;

export type DemoExtension = "pdf" | "zip" | "mp4" | "csv" | "r" | "rmd" | "html";

export interface DemoFile {
  extension: DemoExtension;
  /** PDFs: page count, else null. */
  pages: number | null;
  bytes(): Uint8Array;
}

function lazy(build: () => Uint8Array): () => Uint8Array {
  let bytes: Uint8Array | null = null;
  return () => (bytes ??= build());
}

/** Lecture slides: landscape. */
export function slides(header: string, pages: readonly PdfPage[]): DemoFile {
  return { extension: "pdf", pages: pages.length, bytes: lazy(() => pdfDocument(pages, { landscape: true, header })) };
}

/** Exercise sheets, guides, exams: portrait. */
export function sheet(header: string, pages: readonly PdfPage[]): DemoFile {
  return { extension: "pdf", pages: pages.length, bytes: lazy(() => pdfDocument(pages, { landscape: false, header })) };
}

/** A ZIP archive (code and data of an exercise). */
export function archive(entries: readonly ZipEntry[]): DemoFile {
  return { extension: "zip", pages: null, bytes: lazy(() => zipArchive(entries)) };
}

/** A file of plain bytes (data, a script, a notebook, a stand-in for a video): the real-size demo's other file types. */
export function plain(extension: Exclude<DemoExtension, "pdf" | "zip">, text: string): DemoFile {
  return { extension, pages: null, bytes: lazy(() => utf8Bytes(text)) };
}

/** An exercise sheet with numbered tasks, one task per page. */
export function exerciseSheet(header: string, title: string, tasks: readonly (readonly string[])[]): DemoFile {
  return sheet(
    header,
    tasks.map((lines, index) => ({ heading: index ? `Aufgabe ${index + 1}` : `${title} – Aufgabe 1`, lines })),
  );
}
