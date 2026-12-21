/** The rows of Lizenzen (`LicensesSheet.tsx`), in its own file without React, so it is tested in Node. */

/**
 * A row of `assets/licenses.json` or `licenses.android.json`; `windows` marks what only the Windows app ships (Electron, Chromium).
 * `text` numbers the list's text, or its parts (a Maven library's licence, then its notices) in order.
 */
export interface LicenceRow {
  name: string;
  version: string;
  license: string;
  text: number | number[];
  windows?: boolean;
}

/** One of those files: rows and the texts they number. */
export interface LicenceList<T extends LicenceRow = LicenceRow> {
  packages: T[];
  texts: string[];
}

/** The rows this app ships: everything in the Windows app, all but the Windows app's own on iOS and Android. */
export function shownLicences<T extends LicenceRow>(rows: readonly T[], desktop: boolean): T[] {
  return rows.filter((row) => desktop || !row.windows);
}

/** A row's text: its one text, or its parts with a blank line between them. */
export function licenceText(list: LicenceList, row: LicenceRow): string {
  return [row.text]
    .flat()
    .map((index) => list.texts[index])
    .join("\n\n");
}

/** `list` with `more`'s rows after its own (Android's Maven libraries), their text numbers moved past `list`'s texts. */
export function joinLicences(list: LicenceList, more: LicenceList | null): LicenceList {
  if (!more) return list;
  const shift = (text: number | number[]) => [text].flat().map((index) => index + list.texts.length);
  return {
    packages: [...list.packages, ...more.packages.map((row) => ({ ...row, text: shift(row.text) }))],
    texts: [...list.texts, ...more.texts],
  };
}
