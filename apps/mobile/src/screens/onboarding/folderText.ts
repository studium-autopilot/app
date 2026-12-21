import type { FolderState } from "../../native/folderChoice";

/** Where the picker opens first on Android (`TreeAccess.suggestedStart`), as the Files app names the folders. */
export const SUGGESTED_FOLDER = "Documents › Studium Autopilot";

/**
 * A picked tree as the Files app shows its place: "Documents › Studium Autopilot" on the device, "SD-Karte › …" on a card. The
 * tree's document id is "<volume>:<path>"; "primary" is the device's own storage.
 */
export function folderPath(treeUri: string): string {
  const at = treeUri.indexOf("/tree/");
  if (at < 0) return "";
  const id = decodeURIComponent(treeUri.slice(at + "/tree/".length));
  const colon = id.indexOf(":");
  const volume = colon < 0 ? id : id.slice(0, colon);
  const parts = (colon < 0 ? "" : id.slice(colon + 1)).split("/").filter(Boolean);
  if (volume !== "primary") parts.unshift("SD-Karte");
  return parts.length ? parts.join(" › ") : "Interner Speicher";
}

/** The step's row: which folder, and what that means for the student, by the state of its grant. */
export function folderRow(state: FolderState | null): { title: string; meta: string; picked: boolean } {
  switch (state?.kind) {
    case "ready":
      return {
        title: folderPath(state.uri),
        meta: "Andere Apps öffnen deine Unterlagen dort, und sie bleiben auch ohne die App.",
        picked: true,
      };
    case "lost":
      return {
        title: folderPath(state.uri),
        meta: "Nach einer Neuinstallation braucht die App den Ordner noch einmal. Die Dateien darin bleiben.",
        picked: false,
      };
    default:
      return {
        title: SUGGESTED_FOLDER,
        meta: "Vorgeschlagen. Dort öffnen andere Apps deine Unterlagen, und sie bleiben auch ohne die App.",
        picked: false,
      };
  }
}

/** The answer to a cloud provider's folder, which the app refuses: hashing and opening in place need the files on the device. */
export const NOT_LOCAL_TEXT = "Bitte einen Ordner auf dem Gerät wählen, nicht in einer Cloud.";

/**
 * Einstellungen › Unterlagen und Daten on Android: the folder as one row, which picks it again when tapped (`useFolderPick`, the
 * setup's flow). A folder whose grant went while the student is signed in (revoked, the folder deleted or moved) is a problem:
 * the documents have nowhere to go until it is picked again, and the files already in it stay.
 */
export function folderSettingRow(
  state: FolderState | null,
  notLocal: boolean,
): { title: string; detail: string; warn: boolean } {
  if (notLocal)
    return {
      title: state && state.kind !== "none" ? folderPath(state.uri) : SUGGESTED_FOLDER,
      detail: NOT_LOCAL_TEXT,
      warn: true,
    };
  switch (state?.kind) {
    case "ready":
      return {
        title: folderPath(state.uri),
        detail: "Andere Apps öffnen deine Unterlagen dort, und sie bleiben auch ohne die App.",
        warn: false,
      };
    case "lost":
      return { title: folderPath(state.uri), detail: FOLDER_LOST_TEXT, warn: true };
    case "none":
      return { title: "Kein Ordner gewählt", detail: "Tippen und den Ordner für deine Unterlagen wählen.", warn: true };
    default:
      return { title: "Ordner für Unterlagen", detail: "", warn: false };
  }
}

/** The row's line for a lost folder. */
export const FOLDER_LOST_TEXT =
  "Die App erreicht den Ordner nicht mehr. Tippen und ihn neu wählen, die Dateien darin bleiben.";

/** The sync note after a refresh while the folder is lost (`withFolderLost`): no documents came, and where to pick it again. */
export const FOLDER_LOST_NOTE = "Ordner für Unterlagen fehlt. Wähl ihn in Einstellungen › Unterlagen und Daten neu.";
