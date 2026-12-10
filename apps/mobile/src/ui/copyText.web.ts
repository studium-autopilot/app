/** Web harness only (`scripts/web-shot.mjs`): the text goes to the harness log (`copied: <text>`) instead of a clipboard. */
import { harnessLog } from "../debug/harnessLog.web";

export async function copyText(text: string): Promise<boolean> {
  harnessLog(`copied: ${text}`);
  return true;
}
