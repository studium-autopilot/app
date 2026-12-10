import { afterEach, describe, expect, it } from "vitest";
import type { SqlParams } from "../data/db";
import { openNodeDb } from "../data/testing/nodeDb";
import { createTestEnvironment, type TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import type { AppSnapshot } from "./store";
import { idle } from "./testing/idle";

/**
 * The app killed during the demo's first refresh, as App Review testers swipe it away and the simulator screenshot run relaunches
 * it: the next launch ends in revision 2 whatever the point (bug 17.11.2026: Heute without its changes for 15 minutes, or for
 * good, with "Audimax" for the cancelled B180 lecture and deadlines without their module).
 */

/** Monday 9 November 2026, 10:00 in Berlin: the demo's shown week is this one. */
const T0 = Date.UTC(2026, 10, 9, 9, 0);
const MINUTE = 60_000;

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** Asked before every statement of the first refresh; true kills the app right before that statement. */
type KillPoint = (sql: string, params: SqlParams) => boolean;

const writes = (key: string, value?: unknown) => (sql: string, params: SqlParams) =>
  sql.includes("INTO device_value") && params[0] === key && (value === undefined || params[1] === JSON.stringify(value));

/** The `n`th file download starting, in the first sync of revision 1. */
function downloading(n: number): KillPoint {
  let started = 0;
  return (sql, params) => sql.includes("INTO doc_document") && String(params[1]).includes('"file":"downloading"') && ++started === n;
}

/** The first statement after the one `after` matches. */
function rightAfter(after: KillPoint): KillPoint {
  let seen = false;
  return (sql, params) => {
    if (seen) return true;
    seen = after(sql, params);
    return false;
  };
}

/** A fresh install signs in to the demo (as `-saDemo 1` does) and is killed at `at`, in the sign-in or its first refresh. */
async function killedDemo(env: TestEnvironment, at: KillPoint): Promise<void> {
  let kill: () => void = () => undefined;
  const killed = new Promise<void>((resolve) => (kill = resolve));
  // Never closed: its work hangs on the closed file, as a killed app's does.
  const store = createAppStore({
    ...env.deps({ now: () => T0 }),
    openDb: async () =>
      openNodeDb(env.dbPath, (sql, params) => {
        if (!at(sql, params)) return true;
        kill();
        return false;
      }),
  });
  await store.ready;
  void store.actions.saveUniLogin("demo", "x");
  await killed;
}

/**
 * The next launch a minute later, in the foreground: what it shows once its own refresh is done. `signIn`: an install not set up
 * signs in again, as `-saDemo 1` does and App Review would. `centralFirst`: the app comes to the foreground only after a
 * central-only fetch ended (the first-start screen's, which every launch showed for a moment while the store loaded).
 */
async function relaunch(env: TestEnvironment, options: { signIn?: boolean; centralFirst?: boolean } = {}): Promise<AppSnapshot> {
  const inForeground = () => !options.centralFirst;
  const store = createAppStore({ ...env.deps({ now: () => T0 + MINUTE }), autoRefresh: true, inForeground });
  stores.push(store);
  await store.ready;
  if (options.centralFirst) await store.actions.refresh("central");
  if (options.signIn) await store.actions.saveUniLogin("demo", "x");
  // The launch's refresh has started by then, unless the killed one held it back for the 15 minutes.
  await store.foreground();
  await idle(store);
  return store.getSnapshot();
}

function expectRevision2(snapshot: AppSnapshot, kind: "auto" | "user" = "auto"): void {
  expect(snapshot.onboarded).toBe(true);
  expect(snapshot.connections.refreshRuns[0]).toMatchObject({ kind, problem: null, failure: null });
  // Heute's "Änderungen": the cancelled and the moved lecture, S100's edited course page and the new web link.
  expect(snapshot.timetableChanges.map((c) => [c.kind, c.moduleCode, c.date])).toEqual([
    ["cancelled", "B180", "2026-11-10"],
    ["moved", "E230", "2026-11-11"],
  ]);
  expect(snapshot.documents.changes).toHaveLength(2);
  // "7 neue Unterlagen" with B180's "neue Fassung · S. 2–3", not the eleven of revision 1 with nothing opened.
  expect(snapshot.documents.newFiles).toHaveLength(7);
  expect(snapshot.documents.newFiles.filter((f) => f.newVersion !== null).map((f) => f.newVersion?.changedPages)).toEqual([[[2, 3]]]);
  // The deadlines know their module (the widget's "S100", not "Frist").
  const sheet = snapshot.study.events.filter((e) => e.source === "ilias" && e.sourceUrl?.endsWith("/exc/5310130"));
  expect(sheet.map((e) => e.moduleCode)).toEqual(["S100", "S100"]);
}

describe("the demo's first refresh, killed on the way", () => {
  it("sets the demo up again at the next sign-in when killed before the demo student was stored", async () => {
    const env = createTestEnvironment();
    await killedDemo(env, (sql, params) => sql.includes("INTO user_row") && params[0] === "module");
    expectRevision2(await relaunch(env, { signIn: true }), "user");
  });

  it("is done by the next launch when killed while its first sync downloads", async () => {
    const env = createTestEnvironment();
    await killedDemo(env, downloading(10));
    expectRevision2(await relaunch(env));
  });

  it("is not held back by the central data the first-start screen fetched for a moment at that launch", async () => {
    const env = createTestEnvironment();
    await killedDemo(env, downloading(10));
    expectRevision2(await relaunch(env, { centralFirst: true }));
  });

  it("publishes revision 2 at the next launch when killed right before it would have", async () => {
    const env = createTestEnvironment();
    await killedDemo(env, writes("demoPublished", true));
    expectRevision2(await relaunch(env));
  });

  it("compares the Alma timetable at the next launch when killed right after publishing revision 2", async () => {
    const env = createTestEnvironment();
    await killedDemo(env, rightAfter(writes("demoPublished", true)));
    expectRevision2(await relaunch(env));
  });

  it("keeps the timetable and its changes together when killed while storing them", async () => {
    const env = createTestEnvironment();
    await killedDemo(env, writes("sessionChanges"));
    expectRevision2(await relaunch(env));
  });

  it("says the refresh runs in the snapshot the sign-in ends with, so nothing waiting for it sees an idle app first", async () => {
    const env = createTestEnvironment();
    const store = createAppStore({ ...env.deps({ now: () => T0 }) });
    stores.push(store);
    await store.ready;
    const seen: AppSnapshot[] = [];
    const stop = store.subscribe(() => seen.push(store.getSnapshot()));
    await store.actions.saveUniLogin("demo", "x");
    stop();
    expect(seen.find((s) => s.onboarded)?.connections.refresh.running).toBe(true);
  });
});
