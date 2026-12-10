import { defineConfig } from "vitest/config";

/** The eval run only (`run.mjs`); the graders' tests run with the Worker's tests in `npm test`. */
export default defineConfig({
  test: {
    name: "connector-eval",
    include: ["evals/run.eval.ts"],
    testTimeout: 0,
    reporters: ["default"],
  },
});
