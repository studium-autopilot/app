/**
 * How chosen documents reach the share sheet. A binary that can share several files at once (runtime 3, `shareTogether`) puts
 * them in one sheet, so GoodNotes imports them with one "Importieren"; older binaries show one sheet per file, in the order chosen.
 */
export function shareSheets(uris: readonly string[], together: boolean): string[][] {
  if (together && uris.length > 1) return [[...uris]];
  return uris.map((uri) => [uri]);
}

/** "Alle teilen" on a group of files: only where they go in one sheet, and only for at least two files on the device. */
export function sharesGroup(files: readonly { uri: string | null }[], together: boolean): boolean {
  return together && files.filter((file) => file.uri !== null).length > 1;
}
