import { defineConfig } from "vitest/config";

/** Only for the local end-to-end run (`local.e2e.ts`); `npm test` never picks these files up. */
export default defineConfig({
  test: { include: ["e2e/*.e2e.ts"], testTimeout: 60_000 },
});
