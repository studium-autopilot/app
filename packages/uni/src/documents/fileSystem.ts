/**
 * The file system and PDF text the sync needs, injected by the app (expo-file-system and a PDFKit module). Paths are relative to
 * the app container and use "/": documents live under `Documents/` (shown in the Files app), downloads arrive in `tmp/` first.
 * The transport's download `destination` uses the same paths.
 */
import { shortHash } from "@studium-autopilot/core";

/** An entry of a directory; hidden ones (".Trash", iCloud's own) are left out, an evicted iCloud file has its own name. */
export interface DirectoryEntry {
  name: string;
  directory: boolean;
}

export interface FileSystem {
  exists(path: string): Promise<boolean>;
  /** The entries of a directory; null when there is none. For what the student put into the folder, which no row knows. */
  list(path: string): Promise<readonly DirectoryEntry[] | null>;
  /** Creates the directory and its parents; nothing when it exists. */
  mkdir(path: string): Promise<void>;
  /** Moves a file or directory. A file at `to` is replaced; the sync never moves onto an existing directory. */
  move(from: string, to: string): Promise<void>;
  /**
   * A file in the student's folder that the sync keeps in place of its own copy, since it holds that download's bytes already: a
   * download finds it at its target (a crash, a reinstall, another device), or an ILIAS rename finds it at the new name (another
   * device moved it first, an earlier sign-in left it there). It gets what this platform's `move` gives a download (the Windows
   * app's Mark-of-the-Web, iOS's backup exclusion), without being written again. Called before the sync reads its time.
   */
  adopt(path: string): Promise<void>;
  /** Deletes a file; nothing when it is missing. Used for temporary files and for a replaced version the student didn't edit. */
  remove(path: string): Promise<void>;
  /** Bytes of a file, null when it doesn't exist. */
  size(path: string): Promise<number | null>;
  /** Last change of a file in ms, null when it doesn't exist: with the size, how the sync notices that another app changed it. */
  modifiedAt(path: string): Promise<number | null>;
  /** Hex SHA-256 of a file: when the transport didn't hash while streaming, and to recognise a file a crash left behind. */
  hashFile(path: string): Promise<string>;
  /** Deletes a directory that holds nothing; one with anything in it, or none at all, stays as it is. */
  removeEmptyDirectory(path: string): Promise<void>;
}

/** Text of each PDF page in order (PDFKit `page.string`), or "unavailable" when the file has no readable text layer. */
export type PageTexts = (path: string) => Promise<readonly string[] | "unavailable">;

export const DOCUMENTS_DIR = "Documents";
export const TEMP_DIR = "tmp/document-sync";

export function joinPath(...segments: readonly string[]): string {
  return segments.filter((segment) => segment !== "").join("/");
}

export function parentPath(path: string): string {
  const slash = path.lastIndexOf("/");
  return slash < 0 ? "" : path.slice(0, slash);
}

/** One temporary file per document, so a crash leaves at most one file that the next run can find and delete. */
export function tempPathOf(documentId: string): string {
  return `${TEMP_DIR}/${documentId.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 60)}-${shortHash(documentId)}.part`;
}
