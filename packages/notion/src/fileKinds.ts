/**
 * The kinds of documents Notion takes, by extension, with the type it expects; everything else it refuses, and the row links to
 * ILIAS. Videos it would take too, but the app holds none (`mirrorCandidates`).
 */
import type { Viewer } from "./viewer";

const OFFICE = "application/vnd.openxmlformats-officedocument";
const TYPES = new Map(
  Object.entries({
    pdf: "application/pdf",
    txt: "text/plain",
    csv: "text/csv",
    tsv: "text/tab-separated-values",
    md: "text/markdown",
    json: "application/json",
    xml: "application/xml",
    html: "text/html",
    htm: "text/html",
    css: "text/css",
    js: "text/javascript",
    py: "text/x-python",
    yaml: "text/yaml",
    yml: "text/yaml",
    ics: "text/calendar",
    rtf: "application/rtf",
    doc: "application/msword",
    docx: `${OFFICE}.wordprocessingml.document`,
    dotx: `${OFFICE}.wordprocessingml.template`,
    xls: "application/vnd.ms-excel",
    xlsx: `${OFFICE}.spreadsheetml.sheet`,
    xltx: `${OFFICE}.spreadsheetml.template`,
    ppt: "application/vnd.ms-powerpoint",
    pps: "application/vnd.ms-powerpoint",
    pptx: `${OFFICE}.presentationml.presentation`,
    potx: `${OFFICE}.presentationml.template`,
    odt: "application/vnd.oasis.opendocument.text",
    ods: "application/vnd.oasis.opendocument.spreadsheet",
    odp: "application/vnd.oasis.opendocument.presentation",
    epub: "application/epub+zip",
    zip: "application/zip",
    "7z": "application/x-7z-compressed",
    rar: "application/vnd.rar",
    tar: "application/x-tar",
    gz: "application/gzip",
    bz2: "application/x-bzip2",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    svg: "image/svg+xml",
    heic: "image/heic",
    tif: "image/tiff",
    tiff: "image/tiff",
    bmp: "image/bmp",
    avif: "image/avif",
    mp3: "audio/mpeg",
    m4a: "audio/mp4",
    wav: "audio/wav",
    ogg: "audio/ogg",
    aac: "audio/aac",
    flac: "audio/x-flac",
    wma: "audio/x-ms-wma",
  }),
);
/** Plain text under a name Notion doesn't know: code and notebooks of the statistics courses. */
const TEXT = new Set(["r", "rmd", "qmd", "do", "ado", "tex", "bib", "sql", "m", "sh", "ipynb", "log", "dat"]);

/** The name and type a file goes under; null where Notion doesn't take it. */
export function sendAs(name: string): { name: string; type: string } | null {
  const extension = /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? "";
  if (TEXT.has(extension)) return { name: `${name}.txt`, type: "text/plain" };
  const type = TYPES.get(extension);
  return type === undefined ? null : { name, type };
}

/** The block that shows a file on its page; null for one that is only attached. */
export const viewerOf = (type: string): Viewer | null =>
  type === "application/pdf" ? "pdf" : /^image\/(?:png|jpeg|gif|webp|svg)/.test(type) ? "image" : null;
