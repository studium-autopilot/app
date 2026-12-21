import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const fromRoot = (rel: string) => fileURLToPath(new URL(rel, import.meta.url));
const packagesDir = fromRoot("packages/");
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
      fromRoot("apps/mobile"),
      fromRoot("apps/connector"),
      fromRoot("apps/desktop"),
      {
        test: {
          name: "scripts",
          root: fromRoot("."),
          include: ["scripts/*.test.mjs", "eslint-plugin-studium/**/*.test.mjs"],
          testTimeout: GUARD_MS,
          hookTimeout: GUARD_MS,
        },
      },
    ],
  },
});
