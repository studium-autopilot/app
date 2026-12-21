/**
 * Test support, imported only by tests: the measured media pool pages (`fixtures/ilias-pages/media-pool*.html`) varied for cases
 * not captured on Ovidius: other rows, more rows than one page shows, an empty pool, another folder or pool; and the page header
 * with an object's description. Not part of the package API.
 */
import poolFolder from "../../fixtures/ilias-pages/media-pool-folder.html?raw";
import poolRoot from "../../fixtures/ilias-pages/media-pool.html?raw";
import poolSnippet from "../../fixtures/ilias-pages/media-pool-snippet.html?raw";

/** Pool 9600000: its root with folders 9600005–9600007, and folder 9600005 with three videos. Pool 9700000: one snippet. */
export const POOL = {
  ref: "9600000",
  root: poolRoot,
  folder: poolFolder,
  folderId: "9600005",
  snippetRef: "9700000",
  snippet: poolSnippet,
};

const ROW = /<tr class="tblrow\d ilMepListRow">[\s\S]*?<\/tr>\s*/g;
const FOOTER = /<span class="ilTableFootLight">[^<]*<\/span>/g;

/** The rows of a pool page, as markup. */
export const poolRows = (page: string): string[] => page.match(ROW) ?? [];

/** A video row in the measured markup (folder 9600005's first row with another id, title and file). */
export function videoRow(id: string, title: string, file: string): string {
  const [first = ""] = poolRows(poolFolder);
  return first
    .replace("9600016", id)
    .replace(/Aufgabe datei-207\.mp4/g, title)
    .replace("datei-139.mp4", file);
}

/**
 * `page` with these rows and the footer "(from - to von total)", followed by `next` as the table's link to further rows. Without
 * rows or footer it is an empty table, with the message row ILIAS's tables show then (rebuilt, not seen in a pool).
 */
export function withPoolRows(
  page: string,
  rows: readonly string[],
  footer: { from: number; to: number; total: number } | null,
  next?: string,
): string {
  let first = true;
  const body = rows.length
    ? rows.join("\n")
    : '<tr class="tblrow1"><td class="ilCenter" colspan="4">Keine Einträge</td></tr>\n';
  // With more rows, ILIAS also shows the disabled "zurück" as a footer of its own (measured on "allMedia").
  const link = next
    ? ` <span class="ilTableFootLight">zurück</span> <a href="${next.replace(/&/g, "&amp;")}">»</a>`
    : "";
  const foot = footer
    ? `<span class="ilTableFootLight">(${footer.from} - ${footer.to} von ${footer.total})</span>${link}`
    : "";
  return page.replace(ROW, () => (first ? ((first = false), body) : "")).replace(FOOTER, foot);
}

/**
 * A video row with what ILIAS 10's `tpl.media_info.html` writes beyond the measured row: further facts (", Größe: 640x480"), a
 * `div` per note ("Beschriftung: …") and a full-screen item's own block. Rebuilt from the template: four of S100's videos showed a
 * caption on 13.11.2026, a page that wasn't kept.
 */
export function withMediaInfo(
  row: string,
  info: { more?: string; notes?: readonly string[]; fullscreen?: string },
): string {
  const notes = (info.notes ?? []).map((note) => `\n\t<div>${note}</div>`).join("");
  const full = info.fullscreen
    ? `\n<div class="il_info">\n\t<strong>Vollbild</strong><br>\n\tLokale Datei: ${info.fullscreen} (0 Bytes), Format: video/mp4\n</div>`
    : "";
  return row.replace(
    /(Format: video\/mp4)([\s\S]*?)<\/div>/,
    (_, format: string, rest: string) => `${format}${info.more ?? ""}${rest}${notes}\n</div>${full}`,
  );
}

/** `page` (a pool folder's) as the page of another folder of the same pool. */
export const asPoolFolder = (page: string, folderId: string): string =>
  page.replace(/mepitem_id=9600005/g, `mepitem_id=${folderId}`);

/** `page` as a page of another pool (ref and permalink). */
export const asPool = (page: string, from: string, to: string): string => page.split(from).join(to);

/** The page header above the tabs as ILIAS 10 renders it (`ilias-markup.md`): icon, title and the object's full description. */
export const pageHeader = (description: string) => `<div class="media il_HeaderInner">
<img id="headerimage" class="media-object" src="./images/standard/icon_fold.svg" alt="" title="" />
<h1 class="il-page-content-header media-heading ilHeader ">Titel</h1>
<div class="media-body"><div class="ilHeaderDesc">${description}</div></div></div>`;

/** `page` (one with the ILIAS 10 layout) with that header in front of its content. */
export const withPageHeader = (page: string, description: string) =>
  page.replace(
    '<main class="il-layout-page-content">',
    `<main class="il-layout-page-content">${pageHeader(description)}`,
  );
