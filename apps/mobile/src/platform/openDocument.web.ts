/**
 * Web harness only (`scripts/web-shot.mjs`): a browser has no QuickLook and no share sheet, and expo-file-system's `File` has no
 * web implementation. The document's name goes to the harness log (`opened document: <name>`, `shared: <names>`) and the call
 * succeeds, so a run proves which file a tap opens and the flow after it.
 *
 * Inside the Windows app (`apps/desktop`) a document opens as a double click in Explorer would, and sharing opens Windows'
 * share window, both through the main process, which opens nothing outside the student's folder.
 */
import { harnessLog } from "../debug/harnessLog.web";
import { desktopBridge } from "../native/desktopBridge";
import type { OpenResult } from "./openDocument";

const nameOf = (uri: string) => {
  const last = uri.slice(uri.lastIndexOf("/") + 1);
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

export async function openDocument(uri: string): Promise<OpenResult> {
  const desktop = desktopBridge();
  if (desktop) return desktop.files.open(uri);
  harnessLog(`opened document: ${nameOf(uri)}`);
  return "opened";
}

/** Whether several documents go in one sheet: in the Store package, whose share window takes them all. */
export const sharesTogether = (): boolean => desktopBridge()?.sharesTogether ?? false;

export async function shareDocuments(uris: readonly string[]): Promise<number> {
  const desktop = desktopBridge();
  if (desktop) return desktop.files.share(uris);
  harnessLog(`shared: ${uris.map(nameOf).join(", ")}`);
  return uris.length;
}
