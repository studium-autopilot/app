import type { Clock } from "@studium-autopilot/core";
import { demoBoards } from "@studium-autopilot/demo";
import { afterEach, describe, expect, it } from "vitest";
import { addBoard } from "../data/boardRepo";
import { migrate } from "../data/migrations";
import { openNodeDb } from "../data/testing/nodeDb";
import { syncedTx } from "../data/testing/syncedTx";
import { createAppStore, type AppStoreHandle } from "../state/appStore";
import { createTestEnvironment } from "./testing/nodeDeps";

const MONDAY: Clock = { now: () => Date.UTC(2026, 10, 9, 9, 0) };

const stores: AppStoreHandle[] = [];
afterEach(async () => {
  while (stores.length) await stores.pop()?.close();
});

/** An installation that holds a proposed gym page and a thesis page in use. */
async function withBoards() {
  const env = createTestEnvironment();
  const db = openNodeDb(env.dbPath);
  await migrate(db);
  const at = { at: MONDAY.now(), by: "d" };
  for (const page of demoBoards(MONDAY, ["gym-new", "thesis"])) await addBoard(syncedTx(db), page, at);
  await db.close();
  const app = createAppStore(env.deps(MONDAY));
  stores.push(app);
  await app.ready;
  const board = (id: string) => app.getSnapshot().boards.find((view) => view.board.id === id);
  return { env, boards: app.actions.boards, board };
}

const SET = { uebung: "Kniebeuge", gewicht: 82.5, wdh: 8 };

describe("a page an assistant made", () => {
  it("is only proposed until the student takes it, then stands on Heute", async () => {
    const { boards, board } = await withBoards();
    expect(board("gym")).toMatchObject({ state: "offered", onToday: false });
    expect(await boards.addBoardEntry("gym", "satz", SET)).toBeNull();
    await boards.acceptBoard("gym");
    expect(board("gym")).toMatchObject({ state: "on", onToday: true });
    await boards.setBoardOnToday("gym", false);
    expect(board("gym")).toMatchObject({ state: "on", onToday: false });
  });

  it("takes the student's entries for today, and Rückgängig both ways", async () => {
    const { boards, board } = await withBoards();
    await boards.acceptBoard("gym");
    const entry = await boards.addBoardEntry("gym", "satz", SET);
    expect(entry).toMatchObject({ log: "satz", date: "2026-11-09", values: SET });
    expect(board("gym")?.entries).toEqual([entry]);
    await boards.deleteBoardEntry("gym", entry!.id);
    expect(board("gym")?.entries).toEqual([]);
    await boards.restoreBoardEntry("gym", entry!);
    expect(board("gym")?.entries).toEqual([entry]);
  });

  it("takes an entry for a day past, and none for a day to come", async () => {
    const { boards, board } = await withBoards();
    await boards.acceptBoard("gym");
    const entry = await boards.addBoardEntry("gym", "satz", SET, "2026-11-07");
    expect(entry).toMatchObject({ date: "2026-11-07" });
    expect(await boards.addBoardEntry("gym", "satz", SET, "2026-11-10")).toBeNull();
    expect(board("gym")?.entries).toEqual([entry]);
  });

  it("refuses values its log doesn't have", async () => {
    const { boards, board } = await withBoards();
    await boards.acceptBoard("gym");
    expect(await boards.addBoardEntry("gym", "satz", { ...SET, uebung: "Yoga" })).toBeNull();
    expect(await boards.addBoardEntry("gym", "lauf", SET)).toBeNull();
    expect(board("gym")?.entries).toEqual([]);
  });

  it("goes with everything recorded in it, and leaves the other pages alone", async () => {
    const { boards, board } = await withBoards();
    const before = board("bachelorarbeit")?.entries.length;
    await boards.acceptBoard("gym");
    await boards.addBoardEntry("gym", "satz", SET);
    await boards.deleteBoard("gym");
    expect(board("gym")).toBeUndefined();
    expect(board("bachelorarbeit")?.entries.length).toBe(before);
  });

  it("takes the student's colour, and leaves the layout as the assistant wrote it", async () => {
    const { boards, board } = await withBoards();
    await boards.acceptBoard("gym");
    const layout = board("gym")!.board;
    await boards.setBoardColour("gym", "pink");
    expect(board("gym")!.board).toEqual({ ...layout, color: "pink" });
  });
});
