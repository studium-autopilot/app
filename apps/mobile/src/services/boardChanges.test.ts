/** What an assistant's change does to a page the student uses, beside what they did there meanwhile, and Rückgängig. */
import type { BoardChange } from "@studium-autopilot/connector/client";
import { MAX_BOARDS } from "@studium-autopilot/core";
import { afterEach, describe, expect, it } from "vitest";
import { addBoard, putBoard } from "../data/boardRepo";
import { liveRows, syncRow } from "../data/userRows";
import { syncedTx } from "../data/testing/syncedTx";
import { loadUserState } from "../data/userRepo";
import { assistantLine, touchedPage, undoToast } from "../screens/learning/assistantLine";
import type { Act } from "../state/learningActions";
import { applyPlanChange, undoAssistantChanges } from "./assistantChanges";
import { boardActions } from "./boardActions";
import { ENTRY, fresh, PAGE, PROPOSED, SESSION, values } from "./testing/boardsDevice";
import { closeDevices, mathe, MINUTE, NOON } from "./testing/cardsDevice";

afterEach(closeDevices);

/** A device with the thesis page in use, and an assistant's changes to it. */
async function device() {
  const m = await mathe();
  const at = { at: NOON - MINUTE, by: "d" };
  await addBoard(
    syncedTx(m.rt.db),
    { board: PAGE, state: "on", from: { client: "claude.ai", kind: "web" }, onToday: true, entries: [] },
    at,
  );
  m.rt.user = await loadUserState(m.rt.db);
  const act: Act = ((run: (rt: typeof m.rt, ...args: never[]) => unknown) =>
    (...args: never[]) =>
      run(m.rt, ...args)) as unknown as Act;
  const from = { client: "claude.ai", kind: "web" as const };
  let sentId = 0;
  const apply = async (board: BoardChange, sent = NOON) => {
    const received = { id: `c${++sentId}`, sent, from, change: { v: 1 as const, board }, late: false };
    return applyPlanChange(m.rt, received, (stored) => stored);
  };
  const page = () => m.rt.user.boards.find((view) => view.board.id === PAGE.id);
  const line = () => assistantLine(m.rt.device.assistantChanges, m.rt.deps.clock.now());
  return { ...m, apply, page, line, boards: boardActions(act), undo: () => undoAssistantChanges(m.rt) };
}

describe("an assistant's change to a page in use", () => {
  it("gives it the new layout and the entries, says so, and takes both back", async () => {
    const d = await device();
    d.later(2 * MINUTE);
    const layout = { ...PAGE, title: "Thesis", color: "green" as const };
    expect(await d.apply({ id: PAGE.id, layout, entries: [ENTRY, ENTRY] })).toBe(true);
    expect(d.page()).toMatchObject({ board: layout, state: "on", onToday: true });
    expect(d.page()?.entries).toHaveLength(2);
    expect(d.line()).toEqual({
      title: "Von deinem Assistenten (claude.ai)",
      meta: "Seite „Thesis“ geändert, 2 Einträge ergänzt",
      undoable: true,
    });
    expect(touchedPage(d.rt.device.assistantChanges, PAGE.id, NOON)).toBe(true);
    expect(touchedPage(d.rt.device.assistantChanges, "gym", NOON)).toBe(false);
    expect(undoToast(await d.undo())).toBe("Rückgängig gemacht.");
    expect(d.page()).toMatchObject({ board: PAGE, entries: [], state: "on", onToday: true });
    expect(d.line()).toBeNull();
  });

  it("takes several changes back to the page as it was before the first", async () => {
    const d = await device();
    d.later(2 * MINUTE);
    await d.apply({ id: PAGE.id, layout: { ...PAGE, title: "Eins" } });
    await d.apply({ id: PAGE.id, layout: { ...PAGE, title: "Zwei" } }, NOON + MINUTE);
    expect(d.page()?.board.title).toBe("Zwei");
    await d.undo();
    expect(d.page()?.board).toEqual(PAGE);
  });

  it("keeps the student's colour, also through Rückgängig", async () => {
    const d = await device();
    d.later(MINUTE);
    await d.boards.setBoardColour(PAGE.id, "pink");
    d.later(MINUTE);
    // The assistant read the page before the student chose the colour, or names none and gets the one it read.
    await d.apply({ id: PAGE.id, layout: { ...PAGE, title: "Thesis" } }, NOON - MINUTE / 2);
    expect(d.page()?.board).toMatchObject({ title: "Thesis", color: "pink" });
    await d.undo();
    expect(d.page()?.board).toEqual({ ...PAGE, color: "pink" });
  });

  it("leaves a page the student deleted after it was sent, and says so", async () => {
    const d = await device();
    d.later(2 * MINUTE);
    await d.boards.deleteBoard(PAGE.id);
    expect(await d.apply({ id: PAGE.id, layout: PAGE, entries: [ENTRY] })).toBe(false);
    expect(d.page()).toBeUndefined();
    expect(d.line()).toMatchObject({ meta: "1 Seite gab es schon nicht mehr", undoable: false });
  });

  it("keeps the page where a layout hides what the student recorded since the last upload, until they agreed", async () => {
    const d = await device();
    d.later(2 * MINUTE);
    await d.apply({ id: PAGE.id, entries: [ENTRY] });
    const layout: typeof PAGE = {
      ...PAGE,
      logs: [{ ...SESSION, id: "anders" }],
      headline: undefined,
      blocks: [{ kind: "log", log: "anders" }],
    };
    await d.apply({ id: PAGE.id, layout }, NOON + MINUTE);
    expect(d.page()?.board).toEqual(PAGE);
    await d.apply({ id: PAGE.id, layout, replace: true }, NOON + MINUTE);
    expect(d.page()?.board.logs[0]?.id).toBe("anders");
  });

  it("drops entries the page doesn't take", async () => {
    const d = await device();
    d.later(2 * MINUTE);
    const wrong = [
      { ...ENTRY, log: "gym" },
      { ...ENTRY, values: {} },
      { ...ENTRY, date: "2026-12-24" },
    ];
    expect(await d.apply({ id: PAGE.id, entries: wrong })).toBe(false);
    expect(d.page()?.entries).toEqual([]);
    expect(d.line()).toMatchObject({ meta: "3 Einträge passten nicht auf die Seite", undoable: false });
  });

  it("takes an entry sent for the layout before, which lacks the field the page got since", async () => {
    const d = await device();
    d.later(2 * MINUTE);
    const more = { ...SESSION, fields: [...SESSION.fields, { id: "neu", label: "Neu", kind: "number" as const }] };
    await d.apply({ id: PAGE.id, layout: { ...PAGE, logs: [more, ...PAGE.logs.slice(1)] } });
    expect(await d.apply({ id: PAGE.id, entries: [ENTRY] }, NOON + MINUTE)).toBe(true);
    expect(d.page()?.entries).toMatchObject([{ values }]);
  });

  it("leaves a page alone whose layout a newer app wrote", async () => {
    const d = await device();
    const newer = { ...PAGE, blocks: [{ kind: "map" }] } as unknown as typeof PAGE;
    await putBoard(syncedTx(d.rt.db), PAGE.id, { board: newer }, { at: NOON - 1, by: "d2" });
    d.later(2 * MINUTE);
    expect(await d.apply({ id: PAGE.id, layout: { ...PAGE, title: "Neu" } })).toBe(false);
    await d.apply({ id: PAGE.id, entries: [ENTRY] }, NOON + 1);
    expect(d.line()?.meta).toContain("1 Eintrag passte nicht auf die Seite");
    expect((await syncRow(d.rt.db, "board", PAGE.id))?.value).toContain('"map"');
  });

  it("names nobody when the page changed since on another device", async () => {
    const d = await device();
    d.later(2 * MINUTE);
    await d.apply({ id: PAGE.id, layout: { ...PAGE, title: "Eins" } });
    await putBoard(syncedTx(d.rt.db), PAGE.id, { board: { ...PAGE, title: "Zwei" } }, { at: NOON + MINUTE, by: "d2" });
    expect(undoToast(await d.undo())).toBe("Nichts rückgängig gemacht. 1 Seite wurde seitdem geändert, sie bleibt.");
  });

  it("proposes no thirteenth page", async () => {
    const d = await device();
    d.later(2 * MINUTE);
    for (let i = 1; i <= MAX_BOARDS; i++) await d.apply({ id: `seite-${i}`, layout: { ...PAGE, id: `seite-${i}` } });
    expect(d.rt.user.boards).toHaveLength(MAX_BOARDS);
    expect(d.line()).toMatchObject({ meta: "kein Platz für eine neue Seite (höchstens 12)" });
  });
});

describe("a page an assistant proposes", () => {
  it("gets an id of its own, keeps its entries until the student takes it, and then takes changes by either id", async () => {
    const d = await fresh();
    await d.apply(PROPOSED);
    await d.apply({ id: PAGE.id, layout: { ...PAGE, title: "Neu" }, entries: [ENTRY] }, NOON + 1);
    const [offered, ...others] = await d.pages();
    expect(others).toEqual([]);
    expect(offered).toMatchObject({ state: "offered", board: { title: "Neu" } });
    expect(offered?.board.id).toMatch(new RegExp(`^${PAGE.id}-[0-9a-z]{5}$`));
    expect(offered?.entries).toHaveLength(3);
    expect(await liveRows(d.rt.db, "boardEntry")).toEqual([]);
    const { id } = offered!.board;
    await d.boards.acceptBoard(id);
    await d.apply({ id: PAGE.id, entries: [ENTRY] }, NOON + 2);
    await d.apply({ id, entries: [ENTRY] }, NOON + 3);
    const [taken] = await d.pages();
    expect(taken).toMatchObject({ state: "on" });
    expect(taken?.entries).toHaveLength(5);
  });

  it("stays apart from another assistant's page of the same name", async () => {
    const d = await fresh();
    await d.apply(PROPOSED);
    await d.apply(PROPOSED, NOON, { client: "chatgpt.com", kind: "web" });
    expect(await d.pages()).toHaveLength(2);
  });

  it("doesn't hide what the student recorded when its assistant sends it anew without having read it", async () => {
    const d = await fresh();
    await d.apply(PROPOSED);
    await d.boards.acceptBoard((await d.pages())[0]!.board.id);
    const other = {
      ...PAGE,
      logs: [{ ...SESSION, id: "anders" }],
      headline: undefined,
      blocks: [{ kind: "log", log: "anders" }],
    };
    await d.apply({ id: PAGE.id, layout: other as unknown as typeof PAGE }, NOON + MINUTE);
    expect(await d.pages()).toMatchObject([{ board: { logs: PAGE.logs } }]);
  });

  it("doesn't come back once declined, but does when the student asks again", async () => {
    const d = await fresh();
    await d.apply(PROPOSED);
    await d.boards.deleteBoard((await d.pages())[0]!.board.id);
    expect(await d.apply(PROPOSED, NOON + 1)).toBe(false);
    expect(await d.pages()).toEqual([]);
    d.later(MINUTE);
    await d.apply(PROPOSED, NOON + 2 * MINUTE);
    expect(await d.pages()).toMatchObject([{ state: "offered" }]);
  });

  it("isn't taken by Rückgängig of a change to the page it follows", async () => {
    const d = await device();
    d.later(2 * MINUTE);
    await d.apply({ id: PAGE.id, layout: { ...PAGE, title: "Neu" } });
    await d.boards.deleteBoard(PAGE.id);
    d.later(MINUTE);
    await d.apply({ id: PAGE.id, layout: { ...PAGE, title: "Neu" } }, NOON + 5 * MINUTE);
    await d.undo();
    expect((await loadUserState(d.rt.db)).boards).toMatchObject([{ state: "offered" }]);
  });
});
