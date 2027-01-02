/**
 * In the Windows app (`apps/desktop`) the text goes to Windows' clipboard, through the main process: the page itself gets no
 * permission for it. In the web harness (`scripts/web-shot.mjs`) it goes to the harness log (`copied: <text>`) instead.
 */
import { harnessLog } from "../debug/harnessLog.web";
import { desktopBridge } from "../native/desktopBridge";

/** True when it was copied. */
export async function copyText(text: string): Promise<boolean> {
  const desktop = desktopBridge();
  if (!desktop) {
    harnessLog(`copied: ${text}`);
    return true;
  }
  return desktop.window.copyText(text).then(
    () => true,
    () => false,
  );
}
