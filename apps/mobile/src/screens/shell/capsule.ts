/** Where the capsule is drawn: over a phone's pages, with a sidebar, or over a sheet (`SheetSyncNote`). */
export type CapsulePlace = "pages" | "sidebar" | "sheet";

export interface CapsuleInput {
  /** The Windows app's screens (`desktopScreens`). */
  desktop: boolean;
  place: CapsulePlace;
  /** A sync note is drawn (`syncNote.ts`). */
  note: boolean;
  /** A refresh runs. */
  running: boolean;
}

/**
 * What the capsule shows: the sync note while one is drawn; in the Windows app, where a mouse can't pull, "Aktualisieren" over
 * the pages while there is none (`RefreshButton`), which a sidebar has among its own entries. Over a sheet, which covers the
 * pages, only the Windows app
 * draws it, since only there a refresh starts in a sheet (F5 in a field): the note, or "Aktualisieren" with its spinner while
 * the refresh runs and its note isn't up yet. iOS refreshes from a page's pull and shows the note over the pages alone.
 */
export function capsule({ desktop, place, note, running }: CapsuleInput): "note" | "button" | null {
  if (place === "sheet" && !desktop) return null;
  if (note) return "note";
  if (!desktop || place === "sidebar") return null;
  return place === "pages" || running ? "button" : null;
}
