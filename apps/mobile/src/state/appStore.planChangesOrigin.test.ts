/**
 * A change leaves a row whose value counts from after it was sent (`Written`): the student's edit from when they made it, an
 * applied change from when it was sent, a tick the app moved or carried from the tick's own time. So waiting changes may apply
 * in any order and the newest value stays; only what the student wrote is said to be theirs.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { openNodeDb } from "../data/testing/nodeDb";
import { syncedTx } from "../data/testing/syncedTx";
import { putTick, storedTicks, weighed } from "../data/userRepo";
import { putRow } from "../data/userRows";
import { assistantLine } from "../screens/learning/assistantLine";
import { closeStore, closeStores, DEMO_REFRESH_TEST_MS, linked, NOON, open } from "./testing/connectorStore";
import { BEFORE, inbox, intercept, reopen, s100, share, ticked } from "./testing/planStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

const HOUR = 3_600_000;
const SEMESTER = "WS 2026/27";
const S100 = { module: "S100", semester: SEMESTER };
const A = "planA00000000000000000";
const B = "planB00000000000000000";
const C = "planC00000000000000000";
const lineOf = (store: Awaited<ReturnType<typeof linked>>["store"]) => assistantLine(store.getSnapshot().assistantChanges, NOON);

/** Linked, with the stand-in's own change replaced by the test's (`inbox`). */
async function withInbox(start: "plan" | "plan-new" = "plan") {
  const opened = await linked(start);
  const changes = inbox(opened.server);
  intercept(opened.server, changes.wrap);
  return { ...opened, changes };
}

const ids = (store: Awaited<ReturnType<typeof linked>>["store"]) => store.getSnapshot().assistantChanges.map((record) => record.id);

describe("an assistant's change and who wrote a row", () => {
  it("regression: a change whose fetch fails stops the pass, so no newer change applies before it", async () => {
    const { store, changes } = await withInbox();
    changes.send(A, NOON - 2 * HOUR, { ...S100, understood: ["3"], share: 60 });
    changes.send(B, NOON - HOUR, { ...S100, notUnderstood: ["3"], share: 70 });
    changes.failOnce(A);
    await store.actions.refreshConnections();
    expect([ids(store), s100(store), share(store)]).toEqual([[], BEFORE, null]);
    // The next pass applies both, oldest first: B's values stay.
    await store.actions.refreshConnections();
    expect([ids(store), s100(store)[2], share(store)]).toEqual([[B, A], false, 70]);
    expect(lineOf(store)?.meta).not.toContain("selbst geändert");
  });

  it("regression: the newest of a change, the student's edit and a newer change stays when the oldest applies last", async () => {
    const { store, changes, advance } = await withInbox();
    changes.send(A, NOON - 2 * HOUR, { share: 60 });
    // The student chose 80 % (now); the assistant's next change came later still.
    await store.actions.setPlanSettings({ sharePercent: 80 });
    advance(HOUR);
    changes.send(B, NOON + HOUR - 60_000, { share: 70 });
    changes.failOnce(A);
    await store.actions.refreshConnections();
    expect(share(store)).toBe(80);
    // A, older than the student's 80 %, leaves it and says so; B, newer, applies.
    await store.actions.refreshConnections();
    expect([share(store), ids(store)]).toEqual([70, [B, A]]);
    expect(store.getSnapshot().assistantChanges.find((record) => record.id === A)).toMatchObject({ shareKept: true });
  });

  it("regression: a change from a connection confirmed later, older than one already applied, leaves the newer one's values", async () => {
    const { store, changes } = await withInbox("plan-new");
    changes.send(A, NOON - 2 * HOUR, { ...S100, notUnderstood: ["3"], share: 60 }, "grant-chatgpt.com");
    changes.send(B, NOON - HOUR, { ...S100, understood: ["3"], share: 70 });
    await store.actions.refreshConnections();
    expect([ids(store), ticked(store, 3), share(store)]).toEqual([[B], true, 70]);
    await store.actions.confirmConnection("grant-chatgpt.com");
    expect([ticked(store, 3), share(store), ids(store)]).toEqual([true, 70, [B]]);
  });

  it("regression: a tick carried to another list keeps the student's time: an older change can't undo it, a newer one can", async () => {
    const first = await linked("plan");
    const title = first.store.getSnapshot().plan.modules.find((module) => module.moduleCode === "S100")?.chapters[2]?.title;
    await closeStore(first.store);
    // An own list made while S100 had no central one: its chapter of chapter 3's title has a key of its own.
    const db = openNodeDb(first.env.dbPath);
    const own = { moduleCode: "S100", semester: SEMESTER, chapters: [{ id: "k003", title }], source: "", since: "2026-11-09", active: true, kept: true };
    await putRow(syncedTx(db), "chapterList", `S100:${SEMESTER}`, own, { at: 1, by: "d" });
    await db.close();
    const changes = inbox(first.server);
    intercept(first.server, changes.wrap);
    const { store, advance } = await open({ env: first.env, server: first.server });
    const id = { moduleCode: "S100", semester: SEMESTER };
    // The student ticks it now, and an hour later goes back to the central list, which carries the tick to chapter 3.
    await store.actions.setUnderstood("S100", `S100:${SEMESTER}:k003`, true);
    advance(HOUR);
    expect(await store.actions.updateChapterList(id, { active: false })).toBe(0);
    expect(ticked(store, 3)).toBe(true);
    // Sent before the student's tick: it stays, and it is the student's.
    changes.send(A, NOON - HOUR, { ...S100, notUnderstood: ["3"] });
    await store.actions.refreshConnections();
    expect(ticked(store, 3)).toBe(true);
    expect(store.getSnapshot().assistantChanges[0]).toMatchObject({ id: A, kept: 1 });
    // Sent after the tick, before the switch: the switch didn't make the tick newer.
    changes.send(B, NOON + HOUR / 2, { ...S100, notUnderstood: ["3"] });
    await store.actions.refreshConnections();
    expect(ticked(store, 3)).toBe(false);
  });

  it("regression: of two changes waiting together the newer one wins over the older one's ticks and share", async () => {
    const { store, changes } = await withInbox();
    changes.send(A, NOON - 2 * HOUR, { ...S100, understood: ["3"], share: 60 });
    changes.send(B, NOON - HOUR, { ...S100, notUnderstood: ["3"], share: 70 });
    await store.actions.refreshConnections();
    await store.actions.checkPlanChanges();
    expect([s100(store)[2], share(store)]).toEqual([false, 70]);
    expect(store.getSnapshot().assistantChanges.map((record) => [record.id, record.kept, record.shareKept])).toEqual([
      [B, 0, false],
      [A, 0, false],
    ]);
    expect(lineOf(store)?.meta).not.toContain("selbst geändert");
    // Rückgängig takes both back, newest first.
    await store.actions.undoAssistantChanges();
    expect([s100(store), share(store)]).toEqual([BEFORE, null]);
  });

  it("regression: a tick the app moved to its chapter's new key after the change was sent is no reason to keep", async () => {
    const first = await linked("plan");
    const title = first.store.getSnapshot().plan.modules.find((module) => module.moduleCode === "S100")?.chapters[2]?.title;
    await closeStore(first.store);
    // A tick from before 09.11.2026 for chapter 3, stored long before the change was sent: `moveOldTicks` moves it when the app opens.
    const db = openNodeDb(first.env.dbPath);
    await putRow(syncedTx(db), "tick", "S100:3:0f0f0f0f", { key: "S100:3:0f0f0f0f", moduleCode: "S100", number: "3", title, done: true }, { at: 1, by: "d" });
    await db.close();
    const changes = inbox(first.server);
    changes.send(A, NOON - HOUR, { ...S100, notUnderstood: ["3"] });
    const store = await reopen(first, changes.wrap(first.server.deps.http));
    await store.actions.refreshConnections();
    await store.actions.checkPlanChanges();
    expect(s100(store)[2]).toBe(false);
    expect(store.getSnapshot().assistantChanges[0]).toMatchObject({ id: A, kept: 0, rows: [[`S100:${SEMESTER}:3`, 1, 0]] });
    await store.close();
  });

  it("regression: Rückgängig is the student's own act, so a change sent before it that still waits doesn't overrule it", async () => {
    const { store, changes } = await withInbox();
    changes.send(A, NOON - 3 * HOUR, { ...S100, understood: ["3"], share: 60 });
    await store.actions.refreshConnections();
    expect([s100(store)[2], share(store)]).toEqual([true, 60]);
    await store.actions.undoAssistantChanges();
    // Sent between the first change and the undo, heard only now (a connection confirmed later, the phone offline).
    changes.send(B, NOON - 2 * HOUR, { ...S100, understood: ["3"], share: 70 });
    await store.actions.refreshConnections();
    expect([s100(store), share(store)]).toEqual([BEFORE, null]);
    expect(store.getSnapshot().assistantChanges[0]).toMatchObject({ id: B, kept: 1, shareKept: true, rows: [] });
  });

  it("regression: Rückgängig sets back only what the line showed; what the change only said keeps its time", async () => {
    const { store, changes } = await withInbox();
    // 3 is already not understood: B changes the share and says so of 3.
    changes.send(B, NOON - HOUR, { ...S100, notUnderstood: ["3"], share: 70 });
    await store.actions.refreshConnections();
    expect(await store.actions.undoAssistantChanges()).toEqual({ undone: 1, kept: 0, shareKept: false });
    // Sent after B, before the undo: in time order B, then A, then the undo of B's share. So 3 is ticked.
    changes.send(A, NOON - HOUR / 2, { ...S100, understood: ["3"] });
    await store.actions.refreshConnections();
    expect([ticked(store, 3), share(store)]).toEqual([true, null]);
    expect(store.getSnapshot().assistantChanges[0]).toMatchObject({ id: A, kept: 0, rows: [[`S100:${SEMESTER}:3`, 0, 1]] });
  });

  it("regression: Rückgängig leaves a share the change only said, so a change sent before the undo still sets it", async () => {
    const { store, changes } = await withInbox();
    changes.send(A, NOON - 3 * HOUR, { share: 70 });
    await store.actions.refreshConnections();
    await store.actions.dismissAssistantChanges();
    // B ticks 3 and says 70 %, which already held: the line shows the tick alone, and Rückgängig takes back the tick alone.
    changes.send(B, NOON - 2 * HOUR, { ...S100, understood: ["3"], share: 70 });
    await store.actions.refreshConnections();
    expect(await store.actions.undoAssistantChanges()).toEqual({ undone: 1, kept: 0, shareKept: false });
    changes.send(C, NOON - HOUR, { share: 60 });
    await store.actions.refreshConnections();
    expect([ticked(store, 3), share(store)]).toEqual([false, 60]);
    expect(store.getSnapshot().assistantChanges[0]).toMatchObject({ id: C, shareKept: false });
  });

  it("regression: unticking a chapter in the sheet decides its sub-chapters too, so an older change can't tick one back", async () => {
    const { store, changes, env } = await withInbox();
    const key = (id: string) => `B110:${SEMESTER}:${id}`;
    await store.actions.setUnderstood("B110", key("1"), true);
    // 1.1–1.3 were not ticked before either: the untick still writes them as the student's, from now.
    await store.actions.setUnderstood("B110", key("1"), false);
    changes.send(A, NOON - HOUR, { module: "B110", semester: SEMESTER, understood: ["1/1.1"] });
    await store.actions.refreshConnections();
    const db = openNodeDb(env.dbPath);
    const done = (await storedTicks(db)).filter((tick) => tick.key.startsWith(key("1")) && tick.done);
    await db.close();
    expect(done).toEqual([]);
    expect(store.getSnapshot().assistantChanges[0]).toMatchObject({ id: A, kept: 1, rows: [] });
  });

  it("Rückgängig calls a row the student's only when the student wrote it (another writer: a state no flow makes now)", async () => {
    const first = await withInbox();
    first.changes.send(A, NOON - HOUR, { ...S100, understood: ["3"] });
    await first.store.actions.refreshConnections();
    await closeStore(first.store);
    const db = openNodeDb(first.env.dbPath);
    const three = { key: `S100:${SEMESTER}:3`, moduleCode: "S100", done: false };
    await putTick(syncedTx(db), three, { at: NOON + 1, by: "d" }, weighed({ origin: "assistant", at: NOON - HOUR / 2 }));
    await db.close();
    const { store } = await open({ env: first.env, server: first.server });
    expect(await store.actions.undoAssistantChanges()).toEqual({ undone: 0, kept: 0, shareKept: false });
  });

  it("regression: the student's own edit between two changes stays, the earlier change's rows don't", async () => {
    const { store, changes } = await withInbox();
    changes.send(A, NOON - 3 * HOUR, { ...S100, understood: ["3", "4"] });
    await store.actions.refreshConnections();
    expect(s100(store).slice(2, 4)).toEqual([true, true]);
    // The student unticks 4 in the chapter sheet; the assistant's next change, sent before that, ticks 4 and unticks 3.
    await store.actions.setUnderstood("S100", `S100:${SEMESTER}:4`, false);
    changes.send(B, NOON - 2 * HOUR, { ...S100, understood: ["4"], notUnderstood: ["3"] });
    await store.actions.refreshConnections();
    expect(s100(store).slice(2, 4)).toEqual([false, false]);
    expect(store.getSnapshot().assistantChanges[0]).toMatchObject({ id: B, kept: 1, rows: [[`S100:${SEMESTER}:3`, 1, 0]] });
  });
});
