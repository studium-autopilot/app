import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Clock } from "@studium-autopilot/core";
import type { NotionReturn } from "@studium-autopilot/notion";
import { plainText, type FakePage } from "@studium-autopilot/notion/testing";
import { createWebNotion, type WebNotionStart } from "../native/webNotion";
import type { TestEnvironment } from "../services/testing/nodeDeps";
import { createAppStore, type AppStoreHandle } from "./appStore";
import { cloneSeededDemoEnv, DEMO_REFRESH_TEST_MS } from "./testing/connectorStore";

vi.setConfig({ testTimeout: DEMO_REFRESH_TEST_MS, hookTimeout: DEMO_REFRESH_TEST_MS });

/** Wednesday 11 November 2026, 12:00 in Berlin. */
const NOON = Date.UTC(2026, 10, 11, 11, 0);
const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** Resolves once no sync runs. */
const settled = (store: AppStoreHandle) =>
  vi.waitFor(() => expect(store.getSnapshot().notion.running).toBe(false), { timeout: DEMO_REFRESH_TEST_MS });

/** `all`: with the calendar and the to-dos, not the documents alone. */
async function world(
  start: WebNotionStart = "up",
  given: { env?: TestEnvironment; standIn?: boolean; all?: boolean } = {},
) {
  let now = NOON;
  const clock: Clock = { now: () => now };
  const env = given.env ?? (await cloneSeededDemoEnv());
  const returns: NotionReturn[] = [];
  const web = createWebNotion(start, (back) => void returns.push(back));
  const open = async () => {
    const { standIn, ...rest } = web.deps;
    const store = createAppStore({
      ...env.deps(clock),
      notion: given.standIn === false ? rest : { ...rest, ...(standIn ? { standIn } : {}) },
    });
    stores.push(store);
    await store.ready;
    return store;
  };
  const store = await open();
  if (given.all !== false)
    for (const part of ["entries", "tasks"] as const) await store.actions.notion.setNotionPart(part, true);
  const connect = async (on = store) => {
    expect(await on.actions.notion.startConnect()).toEqual({ kind: "opened" });
    const end = await on.actions.notion.finishConnect(returns.pop() as NotionReturn);
    await settled(on);
    return end;
  };
  const sync = async (on = store) => {
    await on.actions.notion.syncNow();
    await settled(on);
  };
  return { store, env, web, returns, open, connect, sync, later: (ms: number) => void (now += ms) };
}
const names = (pages: readonly FakePage[], prop: string) => pages.map((page) => plainText(page.properties[prop]));
const kindOf = (page: FakePage) => (page.properties.Art as { select: { name: string } }).select.name;
const title = (text: string) => ({ title: [{ type: "text", text: { content: text } }] });

describe("connecting Notion", () => {
  it("sends nothing before the student agreed", async () => {
    const { store, web } = await world();
    await store.foreground();
    await store.backgroundRefresh();
    expect(web.requests).toEqual([]);
    expect(store.getSnapshot().notion).toMatchObject({ available: true, connected: false });
  });

  it("brings ILIAS's documents and nothing else unless the student picks more", async () => {
    const { store, web, connect } = await world("up", { all: false });
    await connect();
    const { notion } = web;
    expect([...notion.sources.values()].map((source) => source.title)).toEqual(["Unterlagen"]);
    const { files, parts, problem } = store.getSnapshot().notion;
    expect(problem).toBeNull();
    expect(files.sent).toBeGreaterThan(5);
    expect(parts.files.url).toMatch(/^https:/);
    const pages = notion.rows("Unterlagen");
    expect(pages).toHaveLength(files.sent + files.linked);
    const pdf = pages.find((page) => notion.shown(page) !== undefined) as FakePage;
    expect(notion.shown(pdf)?.bytes?.length).toBeGreaterThan(100);
    expect(notion.attached(pdf)?.name).toMatch(/\.pdf$/i);
    expect(names(pages, "Ordner").some((folder) => folder.includes(" › "))).toBe(true);
    expect((pdf.properties.Modul as { select: { name: string } }).select.name).toMatch(/^[A-Z]\d+ /);
  });

  it("fills the databases with the semester, and keeps the access out of the snapshot and the database", async () => {
    const { store, env, web, connect } = await world();
    expect(await connect()).toEqual({ kind: "connected" });
    const { notion } = web;
    expect(env.errors).toEqual([]);
    expect(store.getSnapshot().notion).toMatchObject({
      connected: true,
      workspace: "Mein Notion",
      syncedAt: NOON,
      problem: null,
    });
    const calendar = notion.rows("Kalender");
    const kinds = new Set(calendar.map((page) => kindOf(page)));
    for (const kind of ["Vorlesung", "Frist", "Prüfung"]) expect(kinds).toContain(kind);
    expect(names(notion.rows("Aufgaben"), "Aufgabe").sort()).toEqual(
      store
        .getSnapshot()
        .todos.filter((todo) => !todo.done)
        .map((todo) => todo.text)
        .sort(),
    );
    expect(JSON.stringify(calendar[0]?.properties.Modul)).toMatch(/"name":"[A-Z]\d+ /);
    for (const secret of ["ntn_stand-in", "nrt_stand-in"]) {
      expect(JSON.stringify(store.getSnapshot())).not.toContain(secret);
      expect(readFileSync(env.dbPath).includes(Buffer.from(secret))).toBe(false);
    }
  });

  it("sends no grade and no note", async () => {
    const { store, web, connect } = await world();
    const event = store.getSnapshot().study.events.find((one) => one.category === "deadline");
    await store.actions.study.setEventState(event?.id ?? "", { note: "Geheime Notiz" });
    await connect();
    const sent = JSON.stringify([...web.notion.pages.values()].map((page) => page.properties));
    expect(sent).not.toContain("Geheime Notiz");
    expect(sent.toLowerCase()).not.toContain('note"');
    const columns = [...web.notion.sources.values()].flatMap((source) => Object.keys(source.properties));
    expect(columns).not.toContain("Note");
  });

  it.each([
    ["off", "off"],
    ["offline", "unreachable"],
  ] as const)("says so before the browser opens when it can't work: %s", async (start, reason) => {
    const { store, returns } = await world(start);
    expect(await store.actions.notion.startConnect()).toEqual({ kind: "failed", reason });
    expect(returns).toEqual([]);
  });

  it("ends with the student's no, and with an answer to a sign-in it didn't start or that took too long", async () => {
    const { store, web, returns, later } = await world("denied");
    await store.actions.notion.startConnect();
    expect(await store.actions.notion.finishConnect(returns.pop() as NotionReturn)).toMatchObject({ reason: "denied" });
    web.start = "up";
    await store.actions.notion.startConnect();
    const back = returns.pop() as Extract<NotionReturn, { kind: "ticket" }>;
    const foreign = { ...back, challenge: "x".repeat(43) };
    expect(await store.actions.notion.finishConnect(foreign)).toMatchObject({ reason: "expired" });
    later(16 * 60_000);
    expect(await store.actions.notion.finishConnect(back)).toMatchObject({ reason: "expired" });
    expect(store.getSnapshot().notion.connected).toBe(false);
  });

  it("finishes in an app that was ended while the student was in the browser", async () => {
    const { store, returns, open } = await world();
    await store.actions.notion.startConnect();
    await stores.pop()?.close();
    const again = await open();
    expect(await again.actions.notion.finishConnect(returns.pop() as NotionReturn)).toEqual({ kind: "connected" });
    await settled(again);
  });

  it("never lets the demo's invented student into a real Notion", async () => {
    const { store, web } = await world("up", { standIn: false });
    expect(store.getSnapshot().notion.paused).toBe(true);
    expect(await store.actions.notion.startConnect()).toMatchObject({ kind: "failed" });
    expect(web.requests).toEqual([]);
  });
});

describe("kept the same", () => {
  it("writes nothing when nothing changed, after a restart too", async () => {
    const { web, connect, open, sync } = await world();
    await connect();
    await stores.pop()?.close();
    const again = await open();
    await settled(again);
    const before = web.requests.filter((request) => request.startsWith("PATCH")).length;
    const pages = web.notion.pages.size;
    await sync(again);
    expect(web.requests.filter((request) => request.startsWith("PATCH"))).toHaveLength(before);
    expect(web.notion.pages.size).toBe(pages);
  });

  it("takes ticks, new tasks and deleted ones from Notion, and brings the app's there", async () => {
    const { store, web, connect, sync } = await world();
    await store.actions.study.addTodo({ text: "Lerngruppe fragen" });
    await store.actions.study.addTodo({ text: "Skript drucken" });
    await store.actions.study.addTodo({ text: "Altes weg" });
    await connect();
    const { notion } = web;
    const deadline = notion
      .rows("Kalender")
      .find((page) => kindOf(page) === "Frist" && page.properties.Erledigt?.checkbox === false) as FakePage;
    const id = plainText(deadline.properties["Studium-Autopilot-ID"]);
    notion.edit(deadline, { Erledigt: { checkbox: true } });
    notion.edit(notion.row("Aufgaben", "Lerngruppe fragen"), { Erledigt: { checkbox: true } });
    notion.row("Aufgaben", "Altes weg").in_trash = true;
    notion.write("Aufgaben", { Aufgabe: title("Buch leihen"), Fällig: { date: { start: "2026-11-20" } } });
    const printing = store.getSnapshot().todos.find((todo) => todo.text === "Skript drucken");
    await store.actions.study.setTodoDone(printing?.id ?? "", true);
    await sync();
    const { todos, study } = store.getSnapshot();
    expect(study.eventStates.find((state) => state.eventId === id)?.done).toBe(true);
    expect(todos.find((todo) => todo.text === "Lerngruppe fragen")?.done).toBe(true);
    expect(todos.find((todo) => todo.text === "Buch leihen")).toMatchObject({ due: "2026-11-20", done: false });
    expect(todos.some((todo) => todo.text === "Altes weg")).toBe(false);
    expect(notion.row("Aufgaben", "Skript drucken").properties.Erledigt).toMatchObject({ checkbox: true });
  });

  it("renews an access that ran out without the student noticing", async () => {
    const { store, env, web, connect, sync } = await world();
    await connect();
    web.accessToken = "ntn_new";
    await sync();
    expect(store.getSnapshot().notion.problem).toBeNull();
    expect(await env.secrets.get("notion.access")).toContain("ntn_stand-in-1");
  });

  it("asks to connect again only when Notion ended the access, and then goes on with the same page", async () => {
    const { store, web, connect, sync } = await world();
    await connect();
    const pages = web.notion.pages.size;
    web.accessToken = "ntn_other";
    web.refreshToken = "nrt_other";
    await sync();
    expect(store.getSnapshot().notion.problem).toBe("login");
    expect(await connect()).toEqual({ kind: "connected" });
    expect(store.getSnapshot().notion.problem).toBeNull();
    expect(web.notion.pages.size).toBe(pages);
  });

  it("switches a part off that the student deleted in Notion, and makes it again only when they switch it on", async () => {
    const { store, web, connect, sync } = await world();
    await connect();
    web.notion.trash("Unterlagen");
    await sync();
    expect(store.getSnapshot().notion).toMatchObject({
      problem: null,
      parts: { files: { on: false, deleted: true, url: null }, entries: { on: true } },
    });
    const count = web.notion.sources.size;
    await sync();
    expect(web.notion.sources.size).toBe(count);
    await store.actions.notion.setNotionPart("files", true);
    await settled(store);
    expect(store.getSnapshot().notion.parts.files).toMatchObject({ on: true, deleted: false });
    expect(web.notion.rows("Unterlagen").length).toBeGreaterThan(5);
  });

  it("stops when everything is off, and forgets everything when disconnected", async () => {
    const { store, env, web, connect } = await world();
    await connect();
    for (const part of ["files", "entries", "tasks"] as const) await store.actions.notion.setNotionPart(part, false);
    const quiet = web.requests.length;
    await store.foreground();
    await settled(store);
    expect(web.requests).toHaveLength(quiet);
    const pages = web.notion.rows("Kalender").length;
    expect(await store.actions.notion.disconnect()).toBe(true);
    expect(store.getSnapshot().notion).toMatchObject({ connected: false, parts: { entries: { url: null } } });
    expect(await env.secrets.get("notion.access")).toBeNull();
    expect(web.accessToken).toBe("revoked");
    expect(web.notion.rows("Kalender")).toHaveLength(pages);
  });
});
