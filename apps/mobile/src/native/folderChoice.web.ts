/**
 * The Windows app's side of `folderChoice.ts`: the folder the main process keeps the documents in, and Windows' dialog for another one, into
 * which everything moves (`apps/desktop/src/main/files/home.ts`). Null in a browser. `deviceMarker` lets the documents follow it as they
 * follow Android's folder: no sync while it can't be reached, and another folder is checked before a missing file counts as deleted.
 */
import { desktopBridge, type DesktopFolderState } from "./desktopBridge";
import { fileUri } from "./desktopFiles";
import type { DeviceMarker } from "./documentFiles";
import type { FolderChoice, FolderState } from "./folderChoice";

export type { FolderChoice, FolderState, PickProblem, PickResult } from "./folderChoice";

const folder = desktopBridge()?.folder ?? null;

function stateOf({ folder: path, chosen, picks, status }: DesktopFolderState): FolderState {
  const place = { uri: `${fileUri(path, [])}#${picks}`, name: chosen ? path : "" };
  if (status === "lost") return { kind: "lost", ...place };
  return { kind: "ready", ...place, ...(status === "moving" ? { moving: true as const } : {}) };
}

export const folderChoice: FolderChoice | null = folder && {
  state: async () => stateOf(await folder.state()),
  async pick() {
    const kind = await folder.pick();
    if (kind === "picked") return { kind };
    return kind === "same" || kind === "cancelled" ? { kind: "cancelled" } : { kind };
  },
  onChange: (listener) => folder.onChange((state) => listener(stateOf(state))),
};

export const deviceMarker: DeviceMarker | null = folderChoice && {
  // The database is never restored without its files here.
  present: async () => true,
  set: async () => true,
  async folder() {
    const state = await folderChoice.state();
    return state.kind === "ready" ? state.uri : null;
  },
};
