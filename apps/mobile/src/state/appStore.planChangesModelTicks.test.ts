/**
 * The Lernplan-change model check with ticks only (`testing/planModel.ts`): every change and edit is about chapters and
 * sub-chapters, where core's linked rows (a chapter tick, a sub-chapter untick that rewrites the others) are hardest to keep in
 * time order. `PLAN_MODEL_SEEDS` runs more seeds than `npm test` does (the review ran 200).
 */
import { afterEach, describe, it, vi } from "vitest";
import { closeStores, DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";
import { generate } from "./testing/planModel";
import { check, seeds } from "./testing/planModelRun";

vi.setConfig({ testTimeout: 1_800_000, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

describe("Lernplan changes against the time-ordered model, ticks only", () => {
  it("random scenarios of ticks", async () => {
    await check(seeds(1001, 30).map((seed) => [`seed ${seed}`, generate(seed, true)]));
  });
});
