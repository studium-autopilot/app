import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const require = createRequire(import.meta.url);
const mobileReactDir = dirname(require.resolve("react/package.json"));
const expoCryptoDir = dirname(require.resolve("expo-crypto/package.json"));
const expoShim = fileURLToPath(new URL("./src/native/testing/expoShim.ts", import.meta.url));

const expoCryptoWeb = {
  name: "expo-crypto-web",
  enforce: "pre" as const,
  resolveId(source: string, importer?: string) {
    if (!importer?.replaceAll("\\", "/").includes("/expo-crypto/build/")) return null;
    if (source === "./ExpoCrypto" || source === "./ExpoCrypto.js")
      return join(expoCryptoDir, "build/ExpoCrypto.web.js");
    if (source === "./ExpoCryptoAES" || source === "./ExpoCryptoAES.js")
      return join(expoCryptoDir, "build/aes/ExpoCryptoAES.web.js");
    return null;
  },
};

/** The data layer's tests (storage, services, the SQLite store) run in Node on `node:sqlite`; no device or simulator needed. */
export default defineConfig({
  plugins: [expoCryptoWeb],
  resolve: {
    alias: [
      // Keep `react-dom/server` in `src/ui/` tests pinned to apps/mobile's exact React version even when another workspace hoists a newer patch.
      { find: /^react$/, replacement: mobileReactDir },
      { find: /^react\/(.*)/, replacement: `${mobileReactDir}/$1` },
      // Node has no native Expo modules: route `expo` to a minimal web-module shim so `expo-crypto` runs over WebCrypto.
      { find: /^expo$/, replacement: expoShim },
    ],
  },
  test: {
    name: "mobile",
    environment: "node",
    globalSetup: [fileURLToPath(new URL("./src/state/testing/demoSeedCleanup.ts", import.meta.url))],
    include: ["*.test.ts", "src/**/*.test.{ts,tsx}", "widgets/**/*.test.ts", "web-shims/**/*.test.mjs"],
    // A guard against a stuck test, not a slow one. The files that wait for the demo's first refresh (over 100 s on this PC with
    // two `pnpm test` at once) set their own, `state/testing/connectorStore.ts#DEMO_REFRESH_TEST_MS`, so a hang elsewhere fails here.
    testTimeout: 60_000,
    // Closing a store in afterEach waits for its SQLite work; under load (several checks at once) that passed the 10 s default.
    hookTimeout: 60_000,
    // Through Vite, so `native/sealing.test.ts` and `relayAgreement.test.ts` run expo-crypto's JavaScript over its web half.
    server: { deps: { inline: ["expo-crypto"] } },
  },
});
