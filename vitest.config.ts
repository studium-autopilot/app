import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const packagesDir = fileURLToPath(new URL("packages/", import.meta.url));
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
      {
        test: {
          name: "scripts",
          include: ["scripts/*.test.mjs", "eslint-plugin-studium/**/*.test.mjs"],
          testTimeout: GUARD_MS,
          hookTimeout: GUARD_MS,
        },
      },
    ],
  },
});
