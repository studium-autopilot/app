/** The main process's own login state (`uni/loginWatch.ts`), a JSON file in the app-data folder; never synced, never shown. */
import { readFile, rename, writeFile } from "node:fs/promises";
import { INITIAL_LOGIN_STATE, type LoginState, type LoginStateStore } from "@studium-autopilot/uni";

export function loginStateFile(file: string): LoginStateStore {
  // One write at a time, as the vault's: two at once would both write `.new`, and one rename could take the other's half file.
  let writing: Promise<void> = Promise.resolve();
  return {
    async load() {
      try {
        const parsed = JSON.parse(await readFile(file, "utf8")) as Partial<LoginState>;
        return { ...INITIAL_LOGIN_STATE, ...parsed, services: { ...INITIAL_LOGIN_STATE.services, ...parsed.services } };
      } catch {
        // None yet, or damaged: a fresh state. The renderer's own rules still hold until the next answer.
        return INITIAL_LOGIN_STATE;
      }
    },
    save(state) {
      const snapshot = JSON.stringify(state);
      // After a failed write the next one runs all the same; its caller got the error.
      const next = writing
        .catch(() => undefined)
        .then(async () => {
          await writeFile(`${file}.new`, snapshot, "utf8");
          await rename(`${file}.new`, file);
        });
      writing = next;
      return next;
    },
  };
}
