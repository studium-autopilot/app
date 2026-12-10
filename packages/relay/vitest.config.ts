import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    name: "relay",
    environment: "node",
    // Through Vite, so `agreement.test.ts` runs expo-crypto's own JavaScript (the app's `native/sealing.ts`) over its web half.
    server: { deps: { inline: ["expo-crypto"] } },
  },
});
