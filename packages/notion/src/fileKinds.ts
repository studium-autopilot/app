/** The kinds of files Notion takes, by extension, with the type it expects; everything else it refuses, and the row links to ILIAS. */

/** Notion takes a file up to here in one piece; its own limit for the workspace may be lower (5 MB on the free plan). */
export const MAX_ONE_PIECE = 20 * 1024 * 1024;

const OFFICE = "application/vnd.openxmlformats-officedocument";
const TYPES: Readonly<Record<string, string>> = {
  pdf: "application/pdf",
  txt: "text/plain",
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  md: "text/markdown",
  json: "application/json",
  xml: "application/xml",
  html: "text/html",
  rtf: "application/rtf",
  doc: "application/msword",
  docx: `${OFFICE}.wordprocessingml.document`,
  xls: "application/vnd.ms-excel",
  xlsx: `${OFFICE}.spreadsheetml.sheet`,
  ppt: "application/vnd.ms-powerpoint",
  pptx: `${OFFICE}.presentationml.presentation`,
  odt: "application/vnd.oasis.opendocument.text",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  odp: "application/vnd.oasis.opendocument.presentation",
  epub: "application/epub+zip",
  zip: "application/zip",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  heic: "image/heic",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
};
/** Plain text under a name Notion doesn't know: code and notebooks of the statistics courses. */
const TEXT = new Set(["r", "rmd", "qmd", "do", "ado", "tex", "bib", "sql", "m", "sh", "ipynb", "log", "dat"]);

/** The name and type a file goes under; null where Notion doesn't take it. */
export function sendAs(name: string): { name: string; type: string } | null {
  const extension = /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? "";
  if (TEXT.has(extension)) return { name: `${name}.txt`, type: "text/plain" };
  const type = TYPES[extension];
  return type === undefined ? null : { name, type };
}

/** The block that shows a file on its page; null for one that is only attached. */
export const viewerOf = (type: string): "pdf" | "image" | null =>
  type === "application/pdf" ? "pdf" : /^image\/(?:png|jpeg|gif|webp|svg)/.test(type) ? "image" : null;
