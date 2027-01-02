/** Runs one of the small programs beside the app's own (`scripts/storeExtensions.mjs`), which hold what only Windows' own API can do. */
import { execFile } from "node:child_process";

/** Longer than this it hangs: it waits at most 20 s for another run of itself. */
const LIMIT_MS = 30_000;

/** Resolves with what `exe` prints when it ends well; otherwise rejects with an error whose `code` is the program's own word for it, or Node's. */
export const runHelper =
  (exe: string) =>
  (command: string, input: string): Promise<string> =>
    new Promise((resolve, reject) => {
      const child = execFile(exe, [command], { timeout: LIMIT_MS, windowsHide: true }, (error, out, said) =>
        error ? reject(Object.assign(new Error("helper failed"), { code: said || error.code })) : resolve(out),
      );
      // A program that couldn't start or ended early closes the pipe; its end is reported above.
      child.stdin?.on("error", () => undefined);
      child.stdin?.end(input, "utf8");
    });
