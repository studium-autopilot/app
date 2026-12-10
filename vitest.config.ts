import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const packagesDir = fileURLToPath(new URL("packages/", import.meta.url));

/**
 * Each package as its own project, named as its package.json. Vitest's 5 s default was a speed limit in disguise: a test sealing,
 * gzipping or parsing a few MB took 2 to 8 s on a busy PC (1.12.2026). 30 s is a guard against a hang; a test that checks speed
 * counts its thread's CPU time instead. Hooks get the same guard for the same reason: closing Chromium after the fit probe's tests
 * passed Vitest's 10 s while the PC was paging.
 */
const GUARD_MS = 30_000;

const packages = readdirSync(packagesDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => ({
    test: {
      name: (JSON.parse(readFileSync(`${packagesDir}${entry.name}/package.json`, "utf8")) as { name: string }).name,
      root: `${packagesDir}${entry.name}`,
      testTimeout: GUARD_MS,
      hookTimeout: GUARD_MS,
    },
  }));

export default defineConfig({
  test: {
    projects: [
      ...packages,
      "apps/mobile",
      "apps/connector",
      "apps/desktop",
      // The lint rules' tests lint with the app's TypeScript project, which typescript-eslint loads once per process (about 10 s,
      // over 1 GB): one worker for all of them, without isolation, loads it once. A worker per file loaded it six times at once,
      // 8 GB on this PC, and on a busy PC their first tests passed 120 s (1.12.2026). Vitest runs a project with a worker count of
      // its own as a group of its own, after the others.
      {
        test: { name: "lint-rules", include: ["scripts/eslint/*.test.mjs"], testTimeout: 120_000, isolate: false, maxWorkers: 1, sequence: { groupOrder: 1 } },
      },
      { test: { name: "scripts", include: ["scripts/*.test.mjs"], testTimeout: GUARD_MS, hookTimeout: GUARD_MS } },
    ],
  },
});
