import { describe, expect, it } from "vitest";
import { synced, task, textOf, title } from "./testing/device";
import type { FakePage } from "./testing/fakeNotion";
import { newTasks } from "./incoming";
import type { RemoteRow } from "./remote";

describe("what the student does in Notion", () => {
  it("takes ticks into the app, for dates and tasks, and unticks too", async () => {
    const { notion, phone } = await synced();
    notion.edit(notion.row("Calendar", "Sheet 3"), { Done: { checkbox: true } });
    notion.edit(notion.row("Tasks", "Task a"), { Done: { checkbox: true } });
    await phone.sync();
    expect(phone.app.entries.find((row) => row.id === "own:sheet")?.done).toBe(true);
    expect(phone.app.tasks[0]?.done).toBe(true);
    notion.edit(notion.row("Calendar", "Sheet 3"), { Done: { checkbox: false } });
    await phone.sync();
    expect(phone.app.entries.find((row) => row.id === "own:sheet")?.done).toBe(false);
  });

  it("leaves the box of a lesson to the student", async () => {
    const { notion, phone } = await synced();
    const page = notion.rows("Calendar")[0] as FakePage;
    notion.edit(page, { Done: { checkbox: true } });
    phone.set({ entries: phone.app.entries.map((row) => ({ ...row, place: "Room 3" })) });
    await phone.sync();
    expect(page.properties.Done).toMatchObject({ checkbox: true });
    expect(phone.changes).toEqual([]);
  });

  it("adds a task written there once, with its day and module, on every device", async () => {
    const { notion, phone } = await synced();
    notion.write("Tasks", {
      Task: title("Buy the book"),
      Due: { date: { start: "2026-11-15" } },
      Module: { select: { name: "M1 Maths" } },
    });
    notion.write("Tasks", {});
    await phone.sync();
    await phone.sync();
    const added = phone.app.tasks.filter((row) => row.title === "Buy the book");
    expect(added).toMatchObject([{ due: "2026-11-15", module: "M1 Maths", done: false }]);
    expect(phone.app.tasks).toHaveLength(2);
    expect(notion.rows("Tasks")).toHaveLength(3);
  });

  it("leaves a module word of the student's own alone, and knows its own without the comma Notion refuses", async () => {
    const { notion, phone } = await synced({ tasks: [task("a", { module: "M1 Maths" }), task("b")] });
    notion.edit(notion.row("Tasks", "Task a"), { Module: { select: { name: "Mine" } } });
    notion.edit(notion.row("Tasks", "Task b"), { Module: { select: { name: "M2 Law Part 1" } } });
    await phone.sync();
    phone.set({ tasks: phone.app.tasks.map((row) => ({ ...row, title: `${row.title}!` })) });
    await phone.sync();
    expect(notion.row("Tasks", "Task a!").properties.Module).toMatchObject({ select: { name: "Mine" } });
    expect(phone.app.tasks.map((row) => row.module)).toEqual(["M1 Maths", "M2 Law Part 1"]);
  });

  it("takes a copy the student made of a task as a task of its own", async () => {
    const { notion, phone } = await synced();
    notion.wait(60);
    notion.edit(notion.duplicate(notion.row("Tasks", "Task a")), { Task: title("Task a again") });
    await phone.sync();
    await phone.sync();
    expect(phone.app.tasks.map((row) => row.title)).toEqual(["Task a", "Task a again"]);
  });

  it("takes a copy made right away too, but not the second row of two devices that made one at once", async () => {
    const { notion, phone } = await synced({ tasks: [task("a"), task("b")] });
    notion.edit(notion.duplicate(notion.row("Tasks", "Task a")), { Task: title("Task a again") });
    notion.wait(60);
    notion.duplicate(notion.row("Tasks", "Task b")).created_by = { object: "user", id: "app" };
    await phone.sync();
    await phone.sync();
    expect(phone.app.tasks.map((row) => row.title)).toEqual(["Task a", "Task b", "Task a again"]);
  });

  it("knows a copy from the app's own row where Notion names nobody as the student, and by its time where it names no maker", () => {
    const row = (page: string, createdBy: string | null, createdAt = "2026-11-11T10:00:00.000Z"): RemoteRow => ({
      page,
      key: "a",
      createdAt,
      createdBy,
      title: page,
      done: false,
      day: undefined,
      span: "|",
      module: undefined,
      kind: undefined,
      place: "",
      hint: "",
      link: null,
    });
    const first = row("first", "app");
    const later = "2026-11-11T11:00:00.000Z";
    const pagesOf = (...copies: RemoteRow[]) =>
      newTasks([first, ...copies], copies, new Map([["a", first]]), { id: "app", owner: null }).map(({ page }) => page);
    expect(pagesOf(row("theirs", "someone"), row("ours", "app", later))).toEqual(["theirs"]);
    expect(pagesOf(row("soon", null), row("late", null, later))).toEqual(["late"]);
  });

  it("keeps what the student changed there after a sync that took the task in but couldn't write its key", async () => {
    const { notion, phone } = await synced();
    const page = notion.write("Tasks", { Task: title("Original") });
    for (const [change, stored] of [
      ["Changed once", true],
      ["Changed again", false],
    ] as const) {
      notion.failAt = `PATCH pages/${page.id}`;
      expect((await phone.sync()).kind).toBe("stopped");
      // Cut off a moment earlier, not even the device knows what it took in.
      if (!stored) phone.state = { ...phone.state, tasks: {} };
      notion.failAt = null;
      notion.edit(page, { Task: title(change), Key: { rich_text: [] } });
      await phone.sync();
      expect(phone.app.tasks.map((row) => row.title)).toEqual(["Task a", change]);
      expect(textOf(page, "Task")).toBe(change);
      expect(notion.rows("Tasks")).toHaveLength(2);
      notion.edit(page, { Key: { rich_text: [] } });
    }
  });

  it("deletes a task there that was deleted in the app before its key was written", async () => {
    const { notion, phone } = await synced();
    const page = notion.write("Tasks", { Task: title("Never mind") });
    notion.failAt = `PATCH pages/${page.id}`;
    await phone.sync();
    notion.failAt = null;
    phone.set({ tasks: phone.app.tasks.filter((row) => row.title !== "Never mind") });
    await phone.sync();
    await phone.sync();
    expect(phone.app.tasks.map((row) => row.title)).toEqual(["Task a"]);
    expect(notion.rows("Tasks").map((one) => textOf(one, "Task"))).toEqual(["Task a"]);
  });

  it("reads nothing out of a column the student made another type, and goes on with the others", async () => {
    const { notion, phone } = await synced();
    notion.edit(notion.row("Tasks", "Task a"), { Done: { checkbox: true } });
    await phone.sync();
    notion.retype("Tasks", "Done");
    notion.edit(notion.row("Tasks", "Task a"), { Task: title("Renamed") });
    expect((await phone.sync()).kind).toBe("done");
    expect(phone.app.tasks).toMatchObject([{ title: "Renamed", done: true }]);
    phone.set({ tasks: phone.app.tasks.map((row) => ({ ...row, title: "From the app" })) });
    await phone.sync();
    expect(notion.rows("Tasks").map((page) => textOf(page, "Task"))).toEqual(["From the app"]);
    expect(phone.refused).toEqual([]);
  });

  it("deletes every task deleted there, also when the sync was cut off between two of them", async () => {
    const { notion, phone } = await synced({ tasks: [task("a"), task("b")] });
    const [a, b] = [notion.row("Tasks", "Task a"), notion.row("Tasks", "Task b")];
    a.in_trash = true;
    b.in_trash = true;
    notion.failAt = `GET pages/${b.id}`;
    expect((await phone.sync()).kind).toBe("stopped");
    notion.failAt = null;
    await phone.sync();
    expect(phone.app.tasks).toEqual([]);
  });

  it("deletes a task deleted there; a date deleted there stays in the app and is not made again", async () => {
    const { notion, phone } = await synced();
    notion.row("Tasks", "Task a").in_trash = true;
    notion.row("Calendar", "Sheet 3").in_trash = true;
    await phone.sync();
    await phone.sync();
    expect(phone.app.tasks).toEqual([]);
    expect(phone.app.entries).toHaveLength(3);
    expect(notion.rows("Calendar")).toHaveLength(2);
    expect(notion.rows("Tasks")).toHaveLength(0);
  });
});
