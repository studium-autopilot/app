import { describe, expect, it } from "vitest";
import { changeOf } from "./incoming";
import { afterLink } from "./state";
import { day, deadline, device, file, lecture, synced, task, textOf, title, WORDS, writes } from "./testing/device";
import { createFakeNotion, type FakePage } from "./testing/fakeNotion";

const WHEN = { date: day("2026-11-12"), start: 615 };

describe("the first sync", () => {
  it("makes a private database of its own for each part, and no page around them", async () => {
    const { notion, phone } = await synced();
    expect([...notion.sources.values()].map((source) => source.title)).toEqual(["Tasks", "Calendar", "Documents"]);
    expect([...notion.pages.values()].filter((page) => page.parent.type === "workspace")).toHaveLength(0);
    expect(notion.rows("Calendar")).toHaveLength(3);
    expect(notion.row("Tasks", "Task a").properties.Module).toMatchObject({ select: { name: "M1 Maths" } });
    expect(notion.rows("Calendar")[0]?.properties.Date).toMatchObject({
      date: { start: "2026-11-12T10:15:00.000+01:00", end: "2026-11-12T11:45:00.000+01:00" },
    });
    expect(phone.state.sources.entries).toMatchObject({ ready: true, url: expect.stringMatching(/^https:/) as string });
  });

  it("makes nothing of a part the student hasn't picked", async () => {
    const notion = createFakeNotion();
    const phone = device(notion, {}, [file("a")]);
    phone.parts = ["files"];
    expect((await phone.sync()).kind).toBe("done");
    expect([...notion.sources.values()].map((source) => source.title)).toEqual(["Documents"]);
    expect(phone.changes).toEqual([]);
  });

  it("opens the calendar on the month and leaves no view with Notion's own name or the app's key in it", async () => {
    const { notion } = await synced();
    const of = (name: string) =>
      notion.views.filter(
        (view) => view.database === [...notion.sources.values()].find((s) => s.title === name)?.database,
      );
    expect(of("Calendar").map((view) => view.body.name)).toEqual(["Month", "Week", "Next", "All"]);
    expect(of("Tasks").map((view) => view.body.name)).toEqual(["Open", "All"]);
    expect(of("Documents").map((view) => view.body.name)).toEqual(["By module", "Newest"]);
    for (const { body, database } of notion.views) {
      const key = [...notion.sources.values()].find((s) => s.database === database)?.properties.Key?.id;
      const properties = (body.configuration as { properties: { property_id: string; visible: boolean }[] }).properties;
      expect(properties.find((p) => p.property_id === key)).toMatchObject({ visible: false });
    }
  });

  it("goes on where it was cut off, without a second page or row", async () => {
    const notion = createFakeNotion();
    const phone = device(notion);
    for (let limit = 6; (await phone.sync(limit)).kind !== "done"; limit += 3) expect(limit).toBeLessThan(200);
    expect(notion.sources.size).toBe(3);
    expect(notion.rows("Calendar")).toHaveLength(3);
    expect(notion.views).toHaveLength(8);
  });

  it("leaves to-dos out that were done before", async () => {
    const { notion } = await synced({ tasks: [task("a"), task("old", { done: true })] });
    expect(notion.rows("Tasks").map((page) => textOf(page, "Task"))).toEqual(["Task a"]);
  });
});

describe("a later sync", () => {
  it("writes nothing when nothing changed, over more than one page of rows too", async () => {
    const notion = createFakeNotion(2);
    const phone = device(notion);
    await phone.sync();
    const before = writes(notion);
    await phone.sync();
    expect(writes(notion)).toBe(before);
  });

  it("writes only what changed in the app and keeps the student's own title", async () => {
    const { notion, phone } = await synced();
    notion.edit(notion.rows("Calendar")[0] as FakePage, { Name: title("Lecture 5: Elasticity") });
    phone.set({
      entries: phone.app.entries.map((row) =>
        row.when.date === "2026-11-12" ? { ...row, place: "Room 9", hint: "Room 9 instead of Room 1" } : row,
      ),
    });
    const before = writes(notion);
    await phone.sync();
    expect(writes(notion)).toBe(before + 1);
    const page = notion.row("Calendar", "Lecture 5: Elasticity");
    expect([textOf(page, "Place"), textOf(page, "Hint")]).toEqual(["Room 9", "Room 9 instead of Room 1"]);
  });

  it("goes on after the student renamed a property, and without one they deleted", async () => {
    const { notion, phone } = await synced();
    notion.rename("Calendar", "Place", "Room");
    notion.dropProperty("Calendar", "Hint");
    notion.dropProperty("Tasks", "Due");
    phone.set({ entries: phone.app.entries.map((row) => ({ ...row, place: "Room 2", hint: "Moved" })) });
    expect((await phone.sync()).kind).toBe("done");
    expect(notion.rows("Calendar").map((page) => textOf(page, "Room"))).toEqual(["Room 2", "Room 2", "Room 2"]);
    expect(phone.changes).toEqual([]);
  });

  it("does not let one row Notion refuses hold up the others", async () => {
    const notion = createFakeNotion();
    notion.refuse = "Sheet";
    const phone = device(notion);
    expect((await phone.sync()).kind).toBe("done");
    expect(phone.refused).toEqual(["validation_error"]);
    expect(notion.rows("Calendar")).toHaveLength(2);
    notion.refuse = null;
    await phone.sync();
    expect(notion.rows("Calendar")).toHaveLength(3);
  });

  it("writes a change Notion refused once it takes it", async () => {
    const { notion, phone } = await synced();
    notion.refuse = "Renamed";
    phone.set({ tasks: [task("a", { title: "Renamed" })] });
    await phone.sync();
    expect(notion.rows("Tasks").map((page) => textOf(page, "Task"))).toEqual(["Task a"]);
    notion.refuse = null;
    await phone.sync();
    expect(notion.rows("Tasks").map((page) => textOf(page, "Task"))).toEqual(["Renamed"]);
  });
});

describe("what leaves the app", () => {
  it("throws an empty page away, but keeps one with notes and says so on it", async () => {
    const { notion, phone } = await synced({
      entries: [lecture("2026-11-04"), lecture("2026-11-12"), lecture("2026-11-19"), deadline()],
    });
    const noted = notion
      .rows("Calendar")
      .find((p) => JSON.stringify(p.properties.Date).includes("2026-11-19")) as FakePage;
    noted.blocks.push({ type: "paragraph" });
    phone.set({ entries: [], tasks: [] });
    await phone.sync();
    // The past lecture stays as it is, the noted one stays with its hint.
    expect(notion.rows("Calendar").map((page) => textOf(page, "Hint"))).toEqual([WORDS.removed, ""]);
    expect(notion.rows("Tasks")).toHaveLength(0);
  });
});

it("takes no date away while the app is still reading them after a sign-in", async () => {
  const { notion, phone } = await synced();
  const { entries } = phone.app;
  phone.set({ entries: [], complete: false });
  await phone.sync();
  expect(notion.rows("Calendar")).toHaveLength(3);
  const before = writes(notion);
  phone.set({ entries, complete: true });
  await phone.sync();
  expect(writes(notion)).toBe(before);
});

it("keeps a page whose only note is in a column of the student's own, or in its title", async () => {
  const { notion, phone } = await synced({ tasks: [task("a"), task("b")], entries: [lecture("2026-11-12")] });
  notion.addColumn("Tasks", "Notes");
  notion.edit(notion.row("Tasks", "Task a"), { Notes: { rich_text: [{ type: "text", text: { content: "p. 12" } }] } });
  notion.edit(notion.rows("Calendar")[0] as FakePage, { Name: title("Elasticity") });
  phone.set({ entries: [], tasks: [] });
  await phone.sync();
  expect(notion.rows("Tasks").map((page) => textOf(page, "Notes"))).toEqual(["p. 12"]);
  expect(notion.rows("Calendar").map((page) => textOf(page, "Hint"))).toEqual([WORDS.removed]);
});

it("brings a very long title there and back whole", async () => {
  const long = `${"a".repeat(1999)}😀${"b".repeat(3000)}`;
  const { notion, phone } = await synced({ tasks: [task("a", { title: long })] });
  await phone.sync();
  expect(phone.changes).toEqual([]);
  expect(textOf(notion.rows("Tasks")[0] as FakePage, "Task")).toBe(long);
});

describe("another device, or this one connected again", () => {
  it("corrects a lesson that is another one since", async () => {
    const { notion } = await synced({ entries: [lecture("2026-11-12")] });
    const now = lecture("2026-11-12", { when: { ...WHEN, end: 800 }, module: "M2 Law" });
    await device(notion, { entries: [now] }).sync();
    expect(notion.rows("Calendar")).toHaveLength(1);
    const { Date: when, Module: module } = (notion.rows("Calendar")[0] as FakePage).properties;
    expect(JSON.stringify(when)).toContain("T13:20:00");
    expect(module).toMatchObject({ select: { name: "M2 Law" } });
  });

  it("takes the databases over: no second one, no second row, titles and ticks of the student's stay", async () => {
    const { notion } = await synced();
    notion.edit(notion.rows("Calendar")[0] as FakePage, { Name: title("My lecture") });
    notion.edit(notion.row("Calendar", "Sheet 3"), { Done: { checkbox: true } });
    const pages = notion.pages.size;
    const tablet = device(notion);
    expect((await tablet.sync()).kind).toBe("done");
    expect(notion.pages.size).toBe(pages);
    expect(notion.sources.size).toBe(3);
    expect(notion.row("Calendar", "My lecture")).toBeDefined();
    expect(tablet.app.entries.find((row) => row.id === "own:sheet")?.done).toBe(true);
    const before = writes(notion);
    await tablet.sync();
    expect(writes(notion)).toBe(before);
  });
});

describe("the same device connected again after it was disconnected", () => {
  const due = day("2026-11-20");
  const tasks = [task("a", { due, done: true }), task("b"), task("c")];

  it("keeps what the student did in the app meanwhile, and takes what they did in Notion", async () => {
    const { notion, phone } = await synced({ tasks: tasks.map((row) => ({ ...row, done: false })) });
    phone.set({ tasks });
    await phone.sync();
    phone.state = afterLink(phone.state);
    phone.set({ tasks: [task("a", { due })] });
    notion.edit(notion.row("Tasks", "Task a"), { Task: title("Renamed") });
    await phone.sync();
    expect(phone.app.tasks).toEqual([task("a", { due, title: "Renamed" })]);
    expect(notion.rows("Tasks").map((page) => [textOf(page, "Task"), page.properties.Done?.checkbox])).toEqual([
      ["Renamed", false],
    ]);
  });

  it("deletes nothing in the app for what the student cleared away in Notion, and brings it there again", async () => {
    const { notion, phone } = await synced({ tasks: [task("a"), task("b")] });
    phone.state = afterLink(phone.state);
    notion.row("Tasks", "Task a").in_trash = true;
    await phone.sync();
    expect(notion.rows("Tasks").map((page) => textOf(page, "Task"))).toEqual(["Task b", "Task a"]);
    phone.state = afterLink(phone.state);
    notion.trash("Tasks");
    await phone.sync();
    expect(notion.rows("Tasks")).toHaveLength(2);
    expect(phone.changes).toEqual([]);
    expect(phone.app.tasks).toHaveLength(2);
  });

  it("keeps a date unticked in the app meanwhile, and takes one away that is gone since", async () => {
    const { notion, phone } = await synced({ entries: [lecture("2026-11-12"), deadline({ done: true })] });
    notion.edit(notion.row("Calendar", "Lecture"), { Name: title("Elasticity") });
    phone.state = afterLink(phone.state);
    phone.set({ entries: [lecture("2026-11-12"), deadline()] });
    await phone.sync();
    expect(phone.changes).toEqual([]);
    expect(notion.row("Calendar", "Sheet 3").properties.Done).toMatchObject({ checkbox: false });
    phone.state = afterLink(phone.state);
    phone.set({ entries: [lecture("2026-11-12")] });
    await phone.sync();
    expect(notion.rows("Calendar").map((page) => textOf(page, "Name"))).toEqual(["Elasticity"]);
  });

  it("makes no page again that the student deleted before, but all of them in a new database", async () => {
    const { notion, phone } = await synced({}, [file("a"), file("b")]);
    notion.row("Documents", "Slides a").in_trash = true;
    notion.row("Calendar", "Sheet 3").in_trash = true;
    await phone.sync();
    phone.state = afterLink(phone.state);
    const before = writes(notion);
    await phone.sync();
    expect(writes(notion)).toBe(before);
    expect([notion.rows("Documents"), notion.rows("Calendar")].map((rows) => rows.length)).toEqual([1, 2]);
    phone.state = afterLink(phone.state);
    notion.trash("Documents");
    await phone.sync();
    expect(notion.rows("Documents")).toHaveLength(2);
  });
});

it("finds its databases again under any name, among others that are none of its own", async () => {
  const notion = createFakeNotion(2);
  await device(notion, {}, [file("a")]).sync();
  notion.retitle("Documents", "Uni stuff");
  notion.rename("Uni stuff", "Name", "What");
  notion.rename("Uni stuff", "Key", "Hidden");
  const tablet = device(notion, {}, [file("a")]);
  expect((await tablet.sync()).kind).toBe("done");
  expect(notion.sources.size).toBe(3);
  expect(notion.rows("Uni stuff")).toHaveLength(1);
});

describe("when Notion doesn't answer as wished", () => {
  it("waits as long as Notion says and goes on", async () => {
    const { notion, phone } = await synced();
    notion.state = "limited";
    expect((await phone.sync()).kind).toBe("done");
    expect(phone.slept).toBe(2000);
  });

  it.each([
    ["offline", "unreachable"],
    ["login", "login"],
  ] as const)("says why it stopped: %s", async (state, reason) => {
    const { notion, phone } = await synced();
    notion.state = state;
    expect(await phone.sync()).toMatchObject({ kind: "stopped", reason });
  });

  it("stops at a workspace that takes no more pages", async () => {
    const { notion, phone } = await synced();
    notion.state = "blocked";
    phone.set({ tasks: [task("a"), task("b")] });
    expect(await phone.sync()).toMatchObject({ kind: "stopped", reason: "blocked" });
  });

  it("switches a part off whose database the student deleted, and goes on with the others", async () => {
    const { notion, phone } = await synced();
    notion.trash("Tasks");
    phone.set({ entries: [...phone.app.entries, lecture("2026-11-19")] });
    expect((await phone.sync()).kind).toBe("done");
    expect(phone.parts).toEqual(["entries", "files"]);
    expect(notion.rows("Calendar")).toHaveLength(4);
    expect(phone.app.tasks).toHaveLength(1);
    // Cut off right there, it knows the database or the switch is off: never neither, which would make a new one.
    expect(phone.state.sources.tasks).toBeUndefined();
    // Switched on again, it starts anew.
    phone.parts.push("tasks");
    await phone.sync();
    expect(notion.rows("Tasks").map((page) => textOf(page, "Task"))).toEqual(["Task a"]);
  });
});

describe("a task changed on both sides", () => {
  it("takes over only the fields Notion changed, so a tick made meanwhile in the app stays", () => {
    const before = task("a", { due: day("2026-11-12") });
    expect(changeOf(before, { ...before, done: true }, task("a", { title: "New" }))).toEqual({
      title: "New",
      due: null,
    });
    expect(changeOf(before, { ...before, title: "New" }, { ...before, title: "New" })).toBeNull();
  });

  it("keeps a tick that lands between the sync's look at the app and its write", async () => {
    const { notion, phone } = await synced();
    notion.edit(notion.row("Tasks", "Task a"), { Task: title("Renamed") });
    phone.beforeApply = () => phone.set({ tasks: phone.app.tasks.map((row) => ({ ...row, done: true })) });
    await phone.sync();
    expect(phone.app.tasks).toMatchObject([{ title: "Renamed", done: true }]);
    expect(notion.row("Tasks", "Renamed").properties.Done).toMatchObject({ checkbox: true });
  });
});
