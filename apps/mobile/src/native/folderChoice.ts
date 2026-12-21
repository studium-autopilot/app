/**
 * The student's folder as a choice the student makes: Android only (`folderChoice.android.ts`), where the app keeps its documents
 * in a folder the student picks in the system's picker. iOS keeps them in the app's own folder or in iCloud Drive
 * (`services/documentStorage.ts`) and the Windows app in "Dokumente › Studium Autopilot": nothing to pick there, so this is null.
 */

/** The picked folder: none yet, ready with its tree URI and name, or lost (reinstall, restore, revoked, deleted). */
export type FolderState =
  | { kind: "none" }
  | { kind: "ready"; uri: string; name: string }
  | { kind: "lost"; uri: string };

/** The picker's answer; `notLocal` is a cloud provider's folder, which is refused before a grant is taken. */
export type PickResult = { kind: "picked"; uri: string; name: string } | { kind: "cancelled" } | { kind: "notLocal" };

export interface FolderChoice {
  state(): Promise<FolderState>;
  /** Opens the system's folder picker. */
  pick(): Promise<PickResult>;
}

export const folderChoice: FolderChoice | null = null;
