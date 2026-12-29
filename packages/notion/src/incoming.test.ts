import { describe, expect, it } from "vitest";
import { synced, task, title } from "./testing/device";
import type { FakePage } from "./testing/fakeNotion";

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
