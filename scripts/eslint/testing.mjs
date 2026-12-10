/**
 * Test support for the lint rules' tests: one ESLint over the repo's config for all of them (they run in one worker without
 * isolation, vitest.config.ts), and the app's TypeScript project loaded before the first test rather than inside it. typescript-
 * eslint loads that project once per process, about 10 s idle and 40 s with the PC's CPU at 100 % (1.12.2026); as the first
 * test's work it took that test past its timeout on a busy PC.
 */
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";

export const eslint = new ESLint({ cwd: fileURLToPath(new URL("../..", import.meta.url)) });

/** How long the load may take: a stuck load, not a slow one (several times the 40 s of a busy PC). */
export const LOAD_TIMEOUT_MS = 300_000;

let loaded;
/** For each test file's `beforeAll`: lints an app file once, which loads the project; later calls wait for the same load. */
export function loadProject() {
  loaded ??= eslint.lintText("export {};\n", { filePath: "apps/mobile/src/services/studyActions.ts" }).then(([result]) => {
    const fatal = result.messages.find((message) => message.fatal);
    if (fatal) throw new Error(fatal.message);
  });
  return loaded;
}
