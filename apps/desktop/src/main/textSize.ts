/** The text size set in Windows (Settings › Accessibility › Text size), the size the app's window starts with (`zoom.ts`). */
import { execFile } from "node:child_process";
import { join } from "node:path";

/** `reg query`'s answer as a factor: Windows keeps whole percent from 100 to 225, and nothing until the student first sets it. */
export function textSizeOf(answer: string): number {
  const percent = Number.parseInt(/TextScaleFactor\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(answer)?.[1] ?? "", 16);
  return percent >= 100 && percent <= 225 ? percent / 100 : 1;
}

export const windowsTextSize = (): Promise<number> =>
  new Promise((resolve) => {
    const reg = join(process.env["SystemRoot"] ?? "C:\\Windows", "System32", "reg.exe");
    const args = ["query", "HKCU\\Software\\Microsoft\\Accessibility", "/v", "TextScaleFactor"];
    // The window waits for it: after two seconds it opens at 100 %.
    execFile(reg, args, { timeout: 2000, windowsHide: true }, (_error, out) => resolve(textSizeOf(String(out))));
  });
