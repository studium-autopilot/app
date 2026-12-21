import { createRequire } from "node:module";
import { dirname } from "node:path";
import { defineConfig } from "vitest/config";

const require = createRequire(import.meta.url);
const mobileReactDir = dirname(require.resolve("react/package.json"));

/** The data layer's tests (storage, services, the SQLite store) run in Node on `node:sqlite`; no device or simulator needed. */
export default defineConfig({
  resolve: {
    // Keep `react-dom/server` in `src/ui/` tests pinned to apps/mobile's exact React version even when another workspace hoists a newer patch.
    alias: [
      { find: /^react$/, replacement: mobileReactDir },
      { find: /^react\/(.*)/, replacement: `${mobileReactDir}/$1` },
    ],
  },
  test: {
    name: "mobile",
    environment: "node",
    include: ["*.test.ts", "src/**/*.test.{ts,tsx}", "widgets/**/*.test.ts", "web-shims/**/*.test.mjs"],
    // A guard against a stuck test, not a slow one. The files that wait for the demo's first refresh (over 100 s on this PC with
    // two `npm test` at once) set their own, `state/testing/connectorStore.ts#DEMO_REFRESH_TEST_MS`, so a hang elsewhere fails here.
    testTimeout: 60_000,
    // Closing a store in afterEach waits for its SQLite work; under load (several checks at once) that passed the 10 s default.
    hookTimeout: 60_000,
    // Through Vite, so `native/sealing.test.ts` can run expo-crypto's own JavaScript over its web half.
    server: { deps: { inline: ["expo-crypto"] } },
  },
});
