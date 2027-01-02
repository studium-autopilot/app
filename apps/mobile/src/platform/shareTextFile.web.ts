/**
 * In the Windows app (`apps/desktop`) the file is saved through Windows' own "Speichern unter", which Electron opens for a download.
 * In the web harness (`scripts/web-shot.mjs`) its name and lines go to the harness log (`shared file: <name>, <n> lines`).
 */
import { harnessLog } from "../debug/harnessLog.web";
import { desktopBridge } from "../native/desktopBridge";

export async function shareTextFile(name: string, text: string): Promise<boolean> {
  if (!desktopBridge()) {
    harnessLog(`shared file: ${name}, ${text.trimEnd().split("\n").length} lines`);
    return true;
  }
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Not before the save has read it.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}
