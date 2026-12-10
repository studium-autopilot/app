import { defineConfig } from "vitest/config";

/**
 * The Worker's tests run the connector on Miniflare's D1, a few queries per request; under load (the whole repo's checks at once)
 * a flow of many requests passed the 5 s default.
 */
export default defineConfig({
  test: {
    name: "@studium-autopilot/connector-worker",
    // The e2e runs (`e2e/*.e2e.ts`, `npm run e2e`) and the eval (`evals/run.eval.ts`, `npm run eval`) call outside; their helpers'
    // tests run here.
    include: ["src/**/*.test.ts", "e2e/**/*.test.ts", "evals/**/*.test.ts"],
    // Guards against a stuck test or start, not a slow one. Most files start a Miniflare (a workerd process) in a hook, and a test
    // sends tens of requests of a few D1 statements each: seconds on an idle PC; on 1.12.2026, with the PC paging, Miniflare's
    // start and 50 requests at once each passed 30 s.
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
