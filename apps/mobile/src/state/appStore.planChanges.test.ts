/**
 * A Lernplan change an assistant sent (docs/learning.md › Changes from an AI assistant): applied on its own from a confirmed
 * connection, the student's later edit winning, shown with its sender, undone where nothing changed since, never "learnt today".
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AppHttp } from "@studium-autopilot/connector/client";
import { assistantLine, undoToast } from "../screens/learning/assistantLine";
import { closeStores, DEMO_REFRESH_TEST_MS, linked, NOON } from "./testing/connectorStore";
import { AFTER, BEFORE, deletes, fetches, intercept, s100, share, ticked, WEB_PLAN_ID } from "./testing/planStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

afterEach(closeStores);

const S100 = (n: number) => `S100:WS 2026/27:${n}`;
const lineOf = (store: Awaited<ReturnType<typeof linked>>["store"]) => assistantLine(store.getSnapshot().assistantChanges, NOON);

describe("a Lernplan change from an assistant", () => {
  it("is applied on its own, deleted on the server and shown with its sender", async () => {
    const { store, server } = await linked("plan");
    expect(s100(store)).toEqual(BEFORE);
    await store.actions.checkPlanChanges();
    expect(s100(store)).toEqual(AFTER);
    expect(share(store)).toBe(60);
    expect([fetches(server), deletes(server)]).toEqual([1, 1]);
    expect(store.getSnapshot().assistantChanges).toEqual([
      expect.objectContaining({ id: WEB_PLAN_ID, from: { client: "claude.ai", kind: "web" }, share: [null, 60], missing: 0, kept: 0, broken: false }),
    ]);
    expect(lineOf(store)).toEqual({ title: "Von deinem Assistenten (claude.ai)", meta: "3 Kapitel abgehakt · Alles verstanden nach 60 %", undoable: true });
    // Applied once: the next look finds nothing to fetch.
    await store.actions.refreshConnections();
    await store.actions.checkPlanChanges();
    expect([fetches(server), store.getSnapshot().assistantChanges.length]).toEqual([1, 1]);
  });

  it("doesn't count an assistant's tick as learnt today", async () => {
    const { store } = await linked("plan");
    const before = store.getSnapshot().plan;
    await store.actions.checkPlanChanges();
    const after = store.getSnapshot().plan;
    expect(ticked(store, 3)).toBe(true);
    expect([after.done, after.spent]).toEqual([before.done, before.spent]);
    expect(after.done).toEqual([]);
  });

  it("from a connection still new waits until the student answers Ja, also when a server lists it", async () => {
    const { store, server } = await linked("plan-new");
    // A server that listed it anyway (the real one doesn't): the app still waits for Ja.
    intercept(server, (inner): AppHttp => async (request) => {
      const answer = await inner(request);
      if (!answer || request.method !== "GET" || !request.url.endsWith("/v1/link")) return answer;
      const body = JSON.parse(answer.body) as { plan?: unknown[] };
      return { ...answer, body: JSON.stringify({ ...body, plan: [{ id: WEB_PLAN_ID, connection: "grant-chatgpt.com", sent: NOON - 7_200_000, expires: NOON + 86_400_000 }] }) };
    });
    await store.actions.refreshConnections();
    await store.actions.checkPlanChanges();
    expect([s100(store), fetches(server)]).toEqual([BEFORE, 0]);
    await store.actions.confirmConnection("grant-chatgpt.com");
    expect(s100(store)).toEqual(AFTER);
    expect(lineOf(store)?.title).toBe("Von deinem Assistenten (chatgpt.com)");
  });

  it("leaves a tick and the share the student changed after it was sent", async () => {
    const { store } = await linked("plan");
    // The change was sent two hours ago; the student unticks 3 by hand and chooses 80 % now.
    await store.actions.setTick("S100", S100(3), false);
    await store.actions.setPlanSettings({ sharePercent: 80 });
    await store.actions.checkPlanChanges();
    expect(s100(store)).toEqual([true, true, false, true, true, false, false, false]);
    expect(share(store)).toBe(80);
    expect(store.getSnapshot().assistantChanges[0]).toMatchObject({ kept: 1, shareKept: true });
    expect(lineOf(store)?.meta).toBe("2 Kapitel abgehakt · 1 Kapitel hattest du selbst geändert · „Alles verstanden nach“ hattest du selbst geändert");
  });

  it("regression: sets the share although the student moved another Lernplan setting since, and doesn't blame them", async () => {
    const { store } = await linked("plan");
    const preLearn = !store.getSnapshot().plan.settings.preLearn;
    await store.actions.setPlanSettings({ preLearn });
    await store.actions.checkPlanChanges();
    expect(share(store)).toBe(60);
    expect(store.getSnapshot().assistantChanges[0]).toMatchObject({ shareKept: false, share: [null, 60] });
    // The setting the student moved stays as they set it.
    expect(store.getSnapshot().plan.settings.preLearn).toBe(preLearn);
  });

  it("is undone where it still holds, and leaves what the student changed since", async () => {
    const { store } = await linked("plan");
    await store.actions.checkPlanChanges();
    // Since then the student unticked 4 and chose 80 %.
    await store.actions.setUnderstood("S100", S100(4), false);
    await store.actions.setPlanSettings({ sharePercent: 80 });
    expect(await store.actions.undoAssistantChanges()).toEqual({ undone: 2, kept: 1, shareKept: true });
    expect(s100(store)).toEqual(BEFORE);
    expect(share(store)).toBe(80);
    expect(store.getSnapshot().assistantChanges).toEqual([]);
    expect(lineOf(store)).toBeNull();
  });

  it("undoes nothing when the student changed all of it since, and says so", async () => {
    const { store } = await linked("plan");
    await store.actions.checkPlanChanges();
    for (const n of [3, 4, 5]) await store.actions.setUnderstood("S100", S100(n), false);
    await store.actions.setPlanSettings({ sharePercent: 80 });
    const outcome = await store.actions.undoAssistantChanges();
    expect(outcome).toEqual({ undone: 0, kept: 3, shareKept: true });
    expect(undoToast(outcome)).toBe("Nichts rückgängig gemacht. Das alles hast du seitdem selbst geändert.");
    expect([s100(store), share(store), lineOf(store)]).toEqual([BEFORE, 80, null]);
  });

  it("undoes the share where nothing changed since", async () => {
    const { store } = await linked("plan");
    await store.actions.checkPlanChanges();
    expect(await store.actions.undoAssistantChanges()).toEqual({ undone: 4, kept: 0, shareKept: false });
    expect([s100(store), share(store)]).toEqual([BEFORE, null]);
  });

  it("goes from the line with OK and stays applied", async () => {
    const { store } = await linked("plan");
    await store.actions.checkPlanChanges();
    await store.actions.dismissAssistantChanges();
    expect([lineOf(store), s100(store)]).toEqual([null, AFTER]);
  });

  it("names a chapter the list no longer has and applies the rest", async () => {
    const { store, server } = await linked("plan-missing");
    await store.actions.checkPlanChanges();
    expect(s100(store)).toEqual([true, true, true, false, false, false, false, false]);
    expect(store.getSnapshot().assistantChanges[0]).toMatchObject({ missing: 1 });
    expect(lineOf(store)?.meta).toBe("1 Kapitel abgehakt · 1 Kapitel nicht mehr in deiner Liste");
    expect(deletes(server)).toBe(1);
  });

  it("that doesn't open changes nothing, is deleted and says so", async () => {
    const { store, server } = await linked("plan-broken");
    await store.actions.checkPlanChanges();
    expect([s100(store), share(store)]).toEqual([BEFORE, null]);
    expect(store.getSnapshot().assistantChanges[0]).toMatchObject({ broken: true, rows: [] });
    expect(lineOf(store)).toEqual({ title: "Eine Änderung deines Assistenten ließ sich nicht öffnen.", meta: "", undoable: false });
    expect([fetches(server), deletes(server)]).toEqual([1, 1]);
    // Done: not fetched again.
    await store.actions.refreshConnections();
    expect(fetches(server)).toBe(1);
  });

  it("waits without the server and applies once it answers", async () => {
    const { store, server } = await linked("plan");
    server.net.offline = true;
    await store.actions.checkPlanChanges();
    expect(s100(store)).toEqual(BEFORE);
    server.net.offline = false;
    await store.actions.checkPlanChanges();
    expect(s100(store)).toEqual(AFTER);
  });

  it("outlives Trennen with its line and Rückgängig", async () => {
    const { store } = await linked("plan");
    await store.actions.checkPlanChanges();
    await store.actions.disconnectAll();
    expect(store.getSnapshot().connector.linked).toBe(false);
    expect(lineOf(store)?.undoable).toBe(true);
    await store.actions.undoAssistantChanges();
    expect(s100(store)).toEqual(BEFORE);
  });
});
