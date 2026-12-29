import { describe, expect, it } from "vitest";
import { PAGE_QUEUE } from "../client/contract";
import { CARDS, cardsLoad } from "../cards/testing";
import { openPlanChange } from "../plan/changeBlob";
import { memoryPlanInbox, testPlanWriter } from "../plan/testing";
import {
  callTool,
  demoSnapshotAt,
  errorOf,
  fixedClock,
  nodePlatform,
  recordOf,
  TEST_KEY,
  TEST_LINK,
  testHandler,
} from "../testing";
import { LAYOUT, PAGE, withPageRows } from "./testing";

const clock = fixedClock();

async function world(boards: "none" | "before" | "one" | "app's id" = "one") {
  const inbox = memoryPlanInbox();
  const snapshot = await demoSnapshotAt(clock.now());
  const today = snapshot.today;
  const [page] = withPageRows(snapshot).boards!;
  const renamed = { ...page!, layout: { ...page!.layout, id: "leseliste-x8d2k" } };
  const held =
    boards === "one"
      ? withPageRows(snapshot)
      : boards === "app's id"
        ? { ...snapshot, boards: [renamed] }
        : boards === "none"
          ? { ...snapshot, boards: [] }
          : snapshot;
  const { handle } = await testHandler({
    load: { kind: "ok", record: recordOf(held) },
    plan: testPlanWriter(clock, inbox.store, undefined, undefined, PAGE_QUEUE),
    deletes: true,
    cards: (await cardsLoad(CARDS)).load,
    pages: true,
  });
  const waiting = () =>
    Promise.all(
      inbox.entries.map(async ({ id, sealed }) => {
        const opened = await openPlanChange(nodePlatform(), TEST_KEY, TEST_LINK, id, sealed);
        return opened.kind === "ok" ? opened.change : opened.kind;
      }),
    );
  return { today, waiting, inbox, call: (name: string, args: Record<string, unknown>) => callTool(handle, name, args) };
}

describe("pages", () => {
  it("lists the student's pages with the app's figures, and gives one with its layout and latest entries", async () => {
    const { call, today } = await world();
    const figures = [{ label: "Seiten diese Woche", over: "week", value: 20 }];
    expect((await call("pages", {})).structuredContent).toMatchObject({
      pages: [{ id: "leseliste", title: "Leseliste", color: "pink", entries: 2, last_entry: today, figures }],
    });
    const one = (await call("pages", { page: "leseliste" })).structuredContent;
    expect(one).toMatchObject({
      page: PAGE,
      entries: 2,
      figures,
      latest: [{ log: "gelesen", date: today, values: { text: "Mankiw", seiten: 8 } }],
    });
    expect(one?.next).toContain("newest 1 of 2");
    expect(errorOf(await call("pages", { page: "gym" }))).toMatchObject({ code: "unknown_page" });
  });

  it("says when an app before them uploaded the snapshot", async () => {
    const { call } = await world("before");
    expect(errorOf(await call("pages", {}))).toMatchObject({ code: "not_available" });
    expect(errorOf(await call("save_page", { page: PAGE }))).toMatchObject({ code: "not_available" });
  });
});

describe("save_page", () => {
  it("queues a new page with its first entries, for an app that takes pages only", async () => {
    const { call, waiting, inbox, today } = await world("none");
    const entries = [{ log: "gelesen", values: { text: "Akerlof", seiten: 5 } }];
    const saved = await call("save_page", { page: JSON.stringify(PAGE), entries });
    expect(saved.structuredContent).toMatchObject({
      status: "queued",
      page: { id: "leseliste", title: "Leseliste" },
      entries: 1,
    });
    expect(JSON.stringify(saved.structuredContent)).toContain("proposal");
    expect(await waiting()).toEqual([
      { v: 1, board: { id: "leseliste", layout: LAYOUT, entries: [{ ...entries[0], date: today }] } },
    ]);
    expect(inbox.entries[0]).toMatchObject({ cards: false, pages: true });
    const caps = { entries: 10, each: PAGE_QUEUE.each, cards: true };
    expect(await inbox.store.listed(TEST_LINK, clock.now(), caps)).toEqual([]);
    expect(await inbox.store.listed(TEST_LINK, clock.now(), { ...caps, pages: true })).toHaveLength(1);
  });

  it("keeps the page's colour when the agent names none", async () => {
    const { call, waiting } = await world();
    const { color: _, ...without } = PAGE;
    await call("save_page", { page: { ...without, title: "Lesen" } });
    expect(await waiting()).toMatchObject([{ board: { layout: { title: "Lesen", color: "pink" } } }]);
  });

  it("refuses a layout that hides what was recorded until the student agreed", async () => {
    const { call, waiting } = await world();
    const [log] = PAGE.logs;
    const smaller = {
      ...PAGE,
      headline: undefined,
      logs: [{ ...log, fields: [log!.fields[0]] }],
    };
    const refused = errorOf(await call("save_page", { page: smaller }));
    expect(refused).toMatchObject({ code: "loses_entries" });
    expect(refused.message).toContain("gelesen.seiten");
    expect(await waiting()).toEqual([]);
    const renamed = {
      ...log,
      fields: [{ ...log!.fields[0], options: ["Lehrbuch", "Akerlof"] }, ...log!.fields.slice(1)],
    };
    const other = errorOf(await call("save_page", { page: { ...PAGE, logs: [renamed] } }));
    expect(other.message).toContain('gelesen.text "Mankiw"');
    const agreed = await call("save_page", { page: smaller, replace_recorded: true });
    expect(agreed.structuredContent).toMatchObject({ status: "queued" });
    // The app asks again, against what was recorded since the upload, unless the student agreed.
    expect(await waiting()).toMatchObject([{ board: { id: "leseliste", replace: true } }]);
  });

  it("names the page an id already made instead of putting a second one in its place", async () => {
    const { call, waiting } = await world("app's id");
    const refused = errorOf(await call("save_page", { page: PAGE }));
    expect(refused.message).toContain("its id is leseliste-x8d2k");
    expect(await waiting()).toEqual([]);
    const other = await call("save_page", { page: { ...PAGE, id: "leseliste-2" } });
    expect(other.structuredContent).toMatchObject({ status: "queued" });
    const same = await call("save_page", { page: { ...PAGE, id: "leseliste-x8d2k", title: "Lesen" } });
    expect(same.structuredContent).toMatchObject({ status: "queued", waiting: 2 });
  });

  it("stores nothing for a page with problems, which it names all at once", async () => {
    const { call, waiting } = await world("none");
    const refused = errorOf(await call("save_page", { page: { ...PAGE, symbol: "dog", blocks: [] } }));
    expect(refused.message).toMatch(/symbol.*blocks/);
    expect(errorOf(await call("save_page", { page: "{id:" })).message).toContain("not valid JSON");
    expect(errorOf(await call("save_page", {})).code).toBe("invalid_argument");
    const entries = [{ log: "gelesen", values: { text: "Mankiw" } }];
    expect(errorOf(await call("save_page", { page: PAGE, entries })).message).toContain("entries[0]");
    expect(await waiting()).toEqual([]);
  });
});

describe("add_page_entries", () => {
  it("queues entries for a page the student has, checked against its form", async () => {
    const { call, waiting } = await world();
    const entry = { log: "gelesen", date: "2026-11-01", values: { text: "Mankiw", seiten: 3 } };
    const added = await call("add_page_entries", { page: "leseliste", entries: [entry] });
    expect(added.structuredContent).toMatchObject({ status: "queued", entries: 1 });
    expect(await waiting()).toEqual([{ v: 1, board: { id: "leseliste", entries: [entry] } }]);
    // "The same again" is another set, not the call before it repeated.
    const again = await call("add_page_entries", { page: "leseliste", entries: [entry] });
    expect(again.structuredContent).toMatchObject({ status: "queued", waiting: 2 });
    const refused = async (args: Record<string, unknown>) => errorOf(await call("add_page_entries", args)).code;
    expect(await refused({ page: "gym", entries: [entry] })).toBe("unknown_page");
    expect(await refused({ page: "leseliste", entries: [] })).toBe("invalid_argument");
    expect(await refused({ page: "leseliste", entries: [{ ...entry, date: "2099-01-01" }] })).toBe("invalid_argument");
  });
});
