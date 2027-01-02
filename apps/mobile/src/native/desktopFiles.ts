/**
 * The Windows app only (docs/desktop.md): `AppFileSystem` over the bridge. The files are real files in the student's folder
 * (`Documents\Studium Autopilot` or the one they picked), which the main process keeps every path inside; `uri` names them as `file://` URIs for
 * opening and showing in Explorer, and so are the Postfach's opened attachments in their own folder (`DESKTOP_ATTACHMENTS`).
 * There is no iCloud Drive here: `Documents/…` is always that folder.
 */
import { DESKTOP_ATTACHMENTS, type DesktopBridge } from "./desktopBridge";
import type { AppFileSystem } from "./files";

/** How much of a picked file crosses to the main process at once: a video of several hundred MB never sits in one message. */
export const ADD_CHUNK_BYTES = 4 * 1024 * 1024;

/**
 * "Datei hinzufügen": the file the browser's chooser gave (`pickFiles.web.ts#pickUploads`, its `blob:` address) into the student's
 * folder. The main process writes only `tmp/` directly, so it is written there in chunks and then moved into place as a download
 * is, which gives it the Mark-of-the-Web (the app can't tell where the picked file came from; Windows then opens an Office file
 * in Protected View). Never onto a file there: a taken name is refused, as on the iPhone, and one add runs at a time
 * (`createDesktopFiles`), since the main process's move replaces a file a second add of the same name found free before the
 * first was in place.
 */
async function addPicked(files: DesktopBridge["files"], fromUri: string, to: string): Promise<void> {
  if (!fromUri.startsWith("blob:")) throw new Error("addFile: only a picked file's blob: address");
  const [top] = to.split("/");
  if (top !== "Documents" && top !== "Device") throw new Error("addFile outside the student's folder");
  if (await files.exists(to)) throw new Error("addFile: the name is taken");
  const blob = await (await fetch(fromUri)).blob();
  const random = [...crypto.getRandomValues(new Uint8Array(8))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  const staged = `tmp/eigene/${random}`;
  try {
    const writer = await files.openWriter(staged);
    try {
      for (let at = 0; at < blob.size; at += ADD_CHUNK_BYTES) {
        await files.writeChunk(writer, new Uint8Array(await blob.slice(at, at + ADD_CHUNK_BYTES).arrayBuffer()));
      }
    } finally {
      await files.closeWriter(writer);
    }
    await files.move(staged, to);
  } catch (error) {
    await files.remove(staged).catch(() => undefined);
    throw error;
  } finally {
    URL.revokeObjectURL(fromUri);
  }
}

/**
 * `C:\Users\…\Studium Autopilot` plus "a/b c" → `file:///C:/Users/…/Studium%20Autopilot/a/b%20c`; a folder on a share (Documents
 * redirected to `\\server\share\…`) → `file://server/share/…`, the share's host in the URI's host, as Windows reads it back.
 */
export function fileUri(folder: string, rest: readonly string[]): string {
  const share = /^[\\/]{2}[^\\/]/.test(folder);
  const parts = [...folder.split(/[\\/]+/).filter(Boolean), ...rest];
  const [first = "", ...others] = parts;
  const path = others.map(encodeURIComponent).join("/");
  return share ? `file://${encodeURIComponent(first)}/${path}` : `file:///${first}/${path}`;
}

export function createDesktopFiles(bridge: DesktopBridge): AppFileSystem {
  const { files } = bridge;
  // The adds one after the other (`addPicked`): each checks its name once the one before is in place.
  let adding: Promise<unknown> = Promise.resolve();
  let documents = bridge.documentsFolder;
  bridge.folder.onChange((state) => (documents = state.folder));
  return {
    uri(path) {
      const [top = "", ...rest] = path.split("/");
      if (path.startsWith(`${DESKTOP_ATTACHMENTS}/`))
        return fileUri(bridge.attachmentsFolder, path.slice(DESKTOP_ATTACHMENTS.length + 1).split("/"));
      // Only the student's folder and the attachments have a place the student can open; downloads in flight don't.
      return top === "Documents" || top === "Device" ? fileUri(documents, rest) : "";
    },
    setDocumentsRoot: () => undefined,
    exists: (path) => files.exists(path),
    list: (path) => files.list(path),
    mkdir: (path) => files.mkdir(path),
    move: (from, to) => files.move(from, to),
    adopt: (path) => files.adopt(path),
    remove: (path) => files.remove(path),
    size: (path) => files.size(path),
    modifiedAt: (path) => files.modifiedAt(path),
    hashFile: (path) => files.hashFile(path),
    removeEmptyDirectory: (path) => files.removeEmptyDirectory(path),
    stat: (path) => files.stat(path),
    readBytes: (path) => files.readBytes(path),
    writeBytes: (path, bytes) => files.writeBytes(path, bytes),
    ensureLocal: (path) => files.ensureLocal(path),
    removeTree: (path) => files.removeTree(path),
    async openWriter(path) {
      const writer = await files.openWriter(path);
      return { write: (bytes) => files.writeChunk(writer, bytes), close: () => files.closeWriter(writer) };
    },
    addFile: (fromUri, to) => {
      const run = adding.then(() => addPicked(files, fromUri, to));
      adding = run.catch(() => undefined);
      return run;
    },
  };
}
