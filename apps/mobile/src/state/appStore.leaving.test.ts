import { afterEach, expect, it } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import { createDemoTransport } from "@studium-autopilot/demo";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { until } from "./testing/until";

const T0 = Date.UTC(2026, 10, 9, 9, 0);
let now = T0;
const clock: Clock = { now: () => now };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  now = T0;
  while (stores.length) await stores.pop()?.close();
});

/** A student whose app iOS stops at once on leaving; `files` says what a download does, `asked` counts the requests to the university, `held`
 * how often the app asked iOS for time. */
async function student() {
  const env = createTestEnvironment();
  const setUp = createAppStore({ ...env.deps(clock), autoRefresh: false });
  await setUp.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" });
  await setUp.close();
  now += 3_600_000;
  await env.secrets.set("uni.username", "demo");
  await env.secrets.set("uni.password", "x");
  const university = createDemoTransport({
    clock,
    writeFile: (destination, bytes) => env.deps(clock).files.writeBytes(destination, bytes),
  });
  const world = { loading: 0, asked: 0, held: 0 };
  const start = (files: "hang" | "load" | Promise<void>, autoRefresh = true) => {
    const store = createAppStore({
      ...env.deps(clock),
      autoRefresh,
      sleep: async () => undefined,
      centralGet: async () => ({
        status: 200,
        bytes: new TextEncoder().encode(
          JSON.stringify({ schema: 1, erstellt: "2026-11-09", dateien: {}, pause: false }),
        ),
      }),
      transport: {
        ...university,
        text: (request) => {
          world.asked++;
          return university.text(request);
        },
        clearCookies: (hosts) => university.clearCookies(hosts),
        download: async (request) => {
          world.loading++;
          // Longer than the time iOS gives the app after leaving.
          if (files === "hang")
            return new Promise((_, fail) => {
              request.signal?.addEventListener("abort", () => fail(new Error("stopped")));
            });
          if (files !== "load") await files;
          return university.download(request);
        },
      },
      // The app stops 5 s before the end of its time: here at once.
      backgroundTime: {
        begin: async () => ++world.held,
        end: async () => undefined,
        remainingMs: async () => 5_000,
      },
    });
    stores.push(store);
    return store;
  };
  return { start, world };
}
const refresh = (store: AppStoreHandle) => store.getSnapshot().connections.refresh;

it("goes on at the next launch with a refresh that was stopped on leaving, and never calls it up to date", async () => {
  const { start, world } = await student();
  const left = start("hang");
  await left.ready;
  await until(() => expect(world.loading).toBeGreaterThan(0));
  await left.background();
  const { held } = world;
  await until(() => expect(refresh(left).running).toBe(false));
  // No upload begins in the last seconds: it goes with the refresh below.
  expect(world.held).toBe(held);
  expect(refresh(left)).toMatchObject({ problem: null, lastSuccessAt: null, outcome: "partial" });
  await stores.pop()?.close();

  // iOS ended the app; the student opens it again three minutes later.
  now += 3 * 60_000;
  const back = start("load");
  await back.ready;
  await until(() => expect(refresh(back)).toMatchObject({ running: false, lastSuccessAt: now }));
  expect(back.getSnapshot().documents.newFiles.length).toBeGreaterThan(0);
});

it("lets the background task's refresh end by itself when the student opens and leaves the app meanwhile, and starts none for it", async () => {
  const { start, world } = await student();
  let load = () => {};
  const store = start(new Promise((resolve) => (load = resolve)), false);
  const task = store.backgroundRefresh();
  await until(() => expect(world.loading).toBeGreaterThan(0));
  await store.foreground();
  await store.background();
  // Past the moment a refresh of the app's own would have been stopped.
  await new Promise((resolve) => setTimeout(resolve, 50));
  load();
  await task;
  expect(refresh(store)).toMatchObject({ running: false, lastSuccessAt: now });
  await stores.pop()?.close();

  now += 60_000;
  const next = start("load");
  await next.ready;
  const before = world.asked;
  await next.foreground();
  expect(world.asked).toBe(before);
  expect(refresh(next).running).toBe(false);
});
