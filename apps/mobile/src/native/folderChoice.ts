/**
 * The student's folder as a choice the student makes, in the system's picker: on Android, where nothing can be stored without one
 * (`folderChoice.android.ts`), and in the Windows app, which starts with one in "Dokumente" (`folderChoice.web.ts`). iOS keeps the documents
 * in the app's own folder or in iCloud Drive (`services/documentStorage.ts`): nothing to pick there, so this is null.
 */

/**
 * The picked folder: none yet, ready with its URI and name, or lost (reinstall, restore, revoked, deleted, on Windows also a drive that is
 * unplugged). On Windows `name` is its path, "" for the one in "Dokumente", and `moving` says that the documents are on their way to another.
 */
export type FolderState =
  | { kind: "none" }
  | { kind: "ready"; uri: string; name: string; moving?: true }
  | { kind: "lost"; uri: string; name?: string };

/**
 * The picker's answer. `notLocal` is a cloud provider's folder, which Android's side refuses before it takes a grant; on Windows the documents
 * can't go to a `refused` one, and `full` and `failed` left them where they were.
 */
export type PickResult = { kind: "picked"; uri: string; name: string } | { kind: "cancelled" } | { kind: PickProblem };
export type PickProblem = "notLocal" | "refused" | "full" | "cloud" | "failed";

export interface FolderChoice {
  state(): Promise<FolderState>;
  /** Opens the system's folder picker. */
  pick(): Promise<PickResult>;
  /** Windows: a move started or ended, or the folder changed. Returns the unsubscribe. */
  onChange?(listener: (state: FolderState) => void): () => void;
}

export const folderChoice: FolderChoice | null = null;
