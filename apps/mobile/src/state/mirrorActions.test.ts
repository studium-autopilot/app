import { beforeEach, expect, it, vi } from "vitest";
import type { Runtime } from "../services/runtime";

const pushes = vi.hoisted(() => ({ deadlines: [] as number[], done: () => {} }));
vi.mock("../services/mirror/push", () => ({
  FOREGROUND_PUSH_MS: 300_000,
  pushMirror: (_: Runtime, deadline: number) => {
    pushes.deadlines.push(deadline);
    return new Promise<void>((resolve) => (pushes.done = resolve));
  },
}));
vi.mock("../services/mirror/setup", () => ({}));

const { pushAfterRefresh } = await import("./mirrorActions");

const START = 1_000_000;
const runtime = { deps: { clock: { now: () => START + 5_000 } } } as unknown as Runtime;
beforeEach(() => void (pushes.deadlines = []));

it("is done only when the push is, in front too: the store holds iOS's time after leaving until then", async () => {
  let done = false;
  const push = pushAfterRefresh(runtime, { scope: "all", kind: "user" }, START).then(() => (done = true));
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(done).toBe(false);
  pushes.done();
  await push;
  expect(pushes.deadlines).toEqual([START + 305_000]);
});

it("keeps to the background refresh's own budget: iOS's short app refresh, the task's first one, a later round", () => {
  void pushAfterRefresh(runtime, { scope: "all", kind: "background", budgetMs: 15_000 }, START);
  void pushAfterRefresh(runtime, { scope: "all", kind: "background" }, START);
  const round = { taskStartedAt: START - 60_000, budgetMs: 60_000 };
  void pushAfterRefresh(runtime, { scope: "documents", kind: "background", round }, START);
  expect(pushes.deadlines).toEqual([START + 15_000, START + 25_000, START + 60_000]);
});
