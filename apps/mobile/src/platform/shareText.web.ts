/** Web harness only (`scripts/web-shot.mjs`): the text goes to the harness log (`shared: <text>`) instead of a share sheet. */
import { harnessLog } from "../debug/harnessLog.web";

export async function shareText(text: string): Promise<void> {
  harnessLog(`shared: ${text}`);
}
