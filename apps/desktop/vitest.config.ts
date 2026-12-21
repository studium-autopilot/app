import { defineConfig } from "vitest/config";

/** The main process's parts run in Node (Node 24 has `node:sqlite`, as Electron 45's main process does); Electron itself only in `pnpm run smoke`. */
export default defineConfig({
  test: {
    name: "desktop",
    environment: "node",
    include: ["src/**/*.test.ts", "scripts/**/*.test.mjs", "store/**/*.test.mjs"],
    // Guards against a hang, not a slow test: Vitest's 5 s and 10 s defaults are a speed limit in disguise on a busy PC, as the root
    // config's `GUARD_MS` says for the packages, whose tests do the same kind of SQLite and file work.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
