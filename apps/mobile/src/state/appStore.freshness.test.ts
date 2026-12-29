/**
 * How long the student waits: launch, return and tap measured from the outside (the snapshot the screens read, the requests the
 * servers saw) on a semester at the fake university, on virtual time (`testing/universityWorld.ts`).
 * `SA_FRESHNESS=<file>` writes the numbers as JSON.
 */
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createVirtualTime } from "../../../../packages/uni/src/http/virtualTime";
import { createWebFiles } from "../native/webFiles";
import { createTestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import type { AppSnapshot } from "./store";
import { addToFeed, ALMA_FEED, ILIAS, ILIAS_FEED, SLOW, universityWorld, WIFI, type Network } from "./testing/universityWorld";

/** Monday 9 November 2026, 10:00 in Berlin. */
const T0 = Date.UTC(2026, 10, 9, 9, 0);
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const fileState = (s: AppSnapshot, id: string) => s.documents.file(id)?.state ?? "unknown";
const onDevice = (s: AppSnapshot, id: string) => ["new", "seen"].includes(fileState(s, id));

function setup(network: Network) {
  const env = createTestEnvironment();
  const time = createVirtualTime(T0);
  const files = createWebFiles(async (bytes) => createHash("sha256").update(bytes).digest("hex"));
  const world = universityWorld(time, files, network);
  const open = (autoRefresh: boolean): AppStoreHandle =>
    createAppStore({
      ...env.deps(time.clock),
      files,
      sleep: time.sleep,
      transport: world.transport,
      centralGet: world.centralGet,
      autoRefresh,
    });
  return { env, time, world, open };
}

/** Milliseconds from now until each mark first holds in the snapshot; null for one that never did. */
function stopwatch(store: AppStoreHandle, now: () => number, marks: Record<string, (s: AppSnapshot) => boolean>) {
  const from = now();
  const at: Record<string, number | null> = Object.fromEntries(Object.keys(marks).map((name) => [name, null]));
  let emits = 0;
  const look = () => {
    emits++;
    for (const [name, holds] of Object.entries(marks)) if (at[name] === null && holds(store.getSnapshot())) at[name] = now() - from;
  };
  const stop = store.subscribe(look);
  return { read: () => (stop(), { ...at, emits }) };
}

async function measure(network: Network) {
  // Every network starts from the same finished first sync.
  const { env, time, world, open } = setup(WIFI);
  const out: Record<string, unknown> = {};
  const requests = (from: number) => {
    const since = world.asked.slice(from);
    const count = (kind: string) => since.filter((a) => a.kind === kind).length;
    return { page: count("page"), file: count("file"), login: count("login"), feed: count("feed") };
  };
  /** Starts `work` and resolves with the milliseconds until a refresh that began after it has ended. */
  const refreshed = (store: AppStoreHandle, work: () => Promise<unknown>) => {
    const before = store.getSnapshot().connections.refresh.runs;
    const at = time.clock.now();
    void work();
    return new Promise<number>((resolve) => {
      const stop = store.subscribe(() => {
        const { runs, running } = store.getSnapshot().connections.refresh;
        if (runs <= before || running) return;
        stop();
        resolve(time.clock.now() - at);
      });
    });
  };
  /** Milliseconds until the first page of the documents was asked for. */
  const firstPage = (from: number, at: number) => {
    const page = world.asked.slice(from).find((a) => a.kind === "page");
    return page ? page.at - at : null;
  };
  const phase = (name: string) => console.error(name, Math.round(performance.now()), "ms real");

  let store = open(false);
  await time.run(store.ready);
  await time.run(store.actions.study.completeOnboarding({ studyStart: "WS 2025/26", track: "open" }));
  await time.run(store.close());
  await env.secrets.set("uni.username", "student");
  await env.secrets.set("uni.password", "geheim");
  await env.secrets.set("feed.ilias-calendar", ILIAS_FEED);
  await env.secrets.set("feed.alma-timetable", ALMA_FEED);

  phase("first sync");
  // The first sync: a new phone.
  time.clock.advance(HOUR);
  const wall = performance.now();
  store = open(true);
  let from = world.asked.length;
  let watch = stopwatch(store, time.clock.now, {
    timetable: (s) => s.timetable.sessions.length > 0,
    firstFile: (s) => s.documents.newFiles.length > 0,
    allFiles: (s) => s.documents.newFiles.length === 84 * Number(process.env.SA_COURSES ?? 9),
  });
  const first = await time.run(refreshed(store, () => store.ready));
  out.firstSync = { ...watch.read(), done: first, ...requests(from), cpuMs: Math.round(performance.now() - wall) };
  await time.run(store.close());

  phase("morning");
  // The next morning, a cold start: three files came overnight, at a course's top, in a folder and two folders down.
  time.clock.set(T0 + 22 * HOUR);
  world.forgetSessions();
  world.network = network;
  world.feeds.alma = addToFeed(world.feeds.alma, "neu-1", "Nachholtermin Statistik", "20261116", `${ALMA_FEED}#1`);
  world.feeds.ilias = addToFeed(world.feeds.ilias, "neu-2", "Blatt 7 (Abgabetermin)", "20261117", `${ILIAS}/goto.php/exc/9077`);
  world.upload("2000", { ref: "91", title: "Neu im Kurs" });
  world.upload("2012", { ref: "92", title: "Neu im Ordner" });
  world.upload("2105", { ref: "93", title: "Neu im Unterordner" });
  const fresh = {
    timetable: (s: AppSnapshot) => s.timetable.series.some((series) => series.title.includes("Nachholtermin")),
    deadline: (s: AppSnapshot) => s.study.events.some((event) => event.title.includes("Blatt 7")),
    courseFileShown: (s: AppSnapshot) => fileState(s, "91") !== "unknown",
    courseFileReady: (s: AppSnapshot) => onDevice(s, "91"),
    folderFileReady: (s: AppSnapshot) => onDevice(s, "92"),
    deepFileReady: (s: AppSnapshot) => onDevice(s, "93"),
  };
  store = open(true);
  from = world.asked.length;
  watch = stopwatch(store, time.clock.now, fresh);
  let at = time.clock.now();
  const morning = await time.run(refreshed(store, () => store.ready));
  out.coldMorning = { firstPage: firstPage(from, at), ...watch.read(), done: morning, ...requests(from) };

  phase("warm");
  // Back after 20 minutes, the process still alive: one file came into a folder read 20 minutes ago.
  time.clock.advance(20 * MINUTE);
  world.upload("2012", { ref: "94", title: "Eben hochgeladen" });
  from = world.asked.length;
  watch = stopwatch(store, time.clock.now, {
    justUploadedReady: (s) => onDevice(s, "94"),
  });
  at = time.clock.now();
  const warm = await time.run(refreshed(store, () => store.foreground()));
  out.warmReturn = { firstPage: firstPage(from, at), ...watch.read(), done: warm, ...requests(from) };

  phase("tap");
  // A tap on a file while a refresh loads four big ones.
  time.clock.advance(20 * MINUTE);
  for (let i = 0; i < 8; i++) world.upload("2000", { ref: `95${i}`, title: `Aufzeichnung ${i}`, bytes: 30_000_000 });
  world.upload("2000", { ref: "96", title: "Angetippt" });
  const tapped = (async () => {
    const ended = refreshed(store, () => store.foreground());
    while (fileState(store.getSnapshot(), "96") === "unknown") await time.sleep(50);
    await time.sleep(1_000);
    const at = time.clock.now();
    const outcome = onDevice(store.getSnapshot(), "96") ? "there" : await store.actions.documents.downloadDocument("96");
    const ms = time.clock.now() - at;
    await ended;
    return { ms, outcome };
  })();
  out.tapDuringSync = await time.run(tapped);

  phase("lossy");
  // Every fifth transfer breaks off half way: ten new files, and what one return brings.
  time.clock.advance(20 * MINUTE);
  const ten = Array.from({ length: 10 }, (_, i) => `97${i}`);
  for (const ref of ten) world.upload("2000", { ref, title: `Blatt ${ref}` });
  world.lossy = 0.2;
  const broken = await time.run(refreshed(store, () => store.foreground()));
  out.lossyReturn = { done: broken, filesOfTen: ten.filter((ref) => onDevice(store.getSnapshot(), ref)).length };
  world.lossy = 0;

  phase("offline");
  time.clock.advance(20 * MINUTE);
  world.offline = true;
  const offline = await time.run(refreshed(store, () => store.foreground()));
  out.offlineReturn = { done: offline, problem: store.getSnapshot().connections.refresh.problem };
  // The connection is back two minutes later, the app still open or opened again.
  world.offline = false;
  time.clock.advance(2 * MINUTE);
  from = world.asked.length;
  await time.run(store.foreground());
  out.backOnline = { asked: world.asked.length - from };

  for (const [name, part] of Object.entries(out)) {
    // A scenario that asked nothing measured nothing.
    if ("page" in (part as object)) expect((part as { page: number }).page, name).toBeGreaterThan(0);
  }
  await time.run(store.close());
  return { out, errors: env.errors.map(String) };
}

it.each([
  ["wifi", WIFI],
  ["slow", SLOW],
] as const)("measures the student's wait on %s", { timeout: 240_000 }, async (name, network) => {
  const { out, errors } = await measure(network);
  const target = process.env.SA_FRESHNESS;
  if (target) writeFileSync(`${target}.${name}.json`, JSON.stringify(out, null, 1));
  console.log(name, JSON.stringify(out, null, 1));
  expect(errors).toEqual([]);
});
