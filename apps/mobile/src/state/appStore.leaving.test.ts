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

it("goes on at the next launch with a refresh that was stopped on leaving, and never calls it up to date", async () => {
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
  let loading = 0;
  const start = (hang: boolean) => {
    const store = createAppStore({
      ...env.deps(clock),
      autoRefresh: true,
      sleep: async () => undefined,
      centralGet: async () => ({
        status: 200,
        bytes: new TextEncoder().encode(
          JSON.stringify({ schema: 1, erstellt: "2026-11-09", dateien: {}, pause: false }),
        ),
      }),
      transport: {
        ...university,
        text: (request) => university.text(request),
        clearCookies: (hosts) => university.clearCookies(hosts),
        // On the first launch every file takes longer than the time iOS gives the app after leaving.
        download: (request) =>
          hang
            ? new Promise((_, fail) => {
                loading++;
                request.signal?.addEventListener("abort", () => fail(new Error("stopped")));
              })
            : university.download(request),
      },
      // The app stops 5 s before the end of its time: here at once.
      backgroundTime: { begin: async () => 1, end: async () => undefined, remainingMs: async () => 5_000 },
    });
    stores.push(store);
    return store;
  };
  const refresh = (store: AppStoreHandle) => store.getSnapshot().connections.refresh;

  const left = start(true);
  await left.ready;
  await until(() => expect(loading).toBeGreaterThan(0));
  await left.background();
  await until(() => expect(refresh(left).running).toBe(false));
  expect(refresh(left)).toMatchObject({ problem: null, lastSuccessAt: null, outcome: "partial" });
  await stores.pop()?.close();

  // iOS ended the app; the student opens it again three minutes later.
  now += 3 * 60_000;
  const back = start(false);
  await back.ready;
  await until(() => expect(refresh(back)).toMatchObject({ running: false, lastSuccessAt: now }));
  expect(back.getSnapshot().documents.newFiles.length).toBeGreaterThan(0);
});
