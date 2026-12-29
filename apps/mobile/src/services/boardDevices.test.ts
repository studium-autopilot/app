/** A page on two of the student's devices that didn't hear of each other for a while, once their rows meet. */
import { mergeRows, rowId } from "@studium-autopilot/core";
import { afterEach, describe, expect, it } from "vitest";
import { allRows, putSyncedRows } from "../data/userRows";
import { syncedTx } from "../data/testing/syncedTx";
import { loadUserState } from "../data/userRepo";
import { takeLateEntries } from "./boardChanges";
import { ENTRY, fresh, PAGE, PROPOSED } from "./testing/boardsDevice";
import { closeDevices, MINUTE, NOON } from "./testing/cardsDevice";

afterEach(closeDevices);

describe("pages on two devices", () => {
  type Device = Awaited<ReturnType<typeof fresh>>;
  /** Both devices' rows of pages as the relay brings them together, the same on both. */
  async function meet(a: Device, b: Device) {
    const kinds = new Set(["board", "boardEntry"]);
    const rows = async ({ rt }: Device) => (await allRows(rt.db)).filter((row) => kinds.has(row.kind));
    const [one, two] = [await rows(a), await rows(b)];
    const merged = [...mergeRows([...one, ...two]).values()];
    expect(new Map(mergeRows([...two, ...one]))).toEqual(new Map(merged.map((row) => [rowId(row), row])));
    for (const { rt } of [a, b]) {
      await putSyncedRows(syncedTx(rt.db), merged);
      await takeLateEntries(syncedTx(rt.db), rt.device.deviceId);
      rt.user = await loadUserState(rt.db);
    }
    expect(await a.pages()).toEqual(await b.pages());
    return a.pages();
  }
  /** Two devices that hold the same page, in use or proposed. */
  async function both(taken: boolean) {
    const [phone, pad] = [await fresh("phone"), await fresh("pad")];
    await phone.apply(PROPOSED);
    const { id } = (await phone.pages())[0]!.board;
    if (taken) await phone.boards.acceptBoard(id);
    await meet(phone, pad);
    phone.later(MINUTE);
    pad.later(2 * MINUTE);
    return { phone, pad, id };
  }

  it("both stay where each took one of the same name, and deleting one leaves the other", async () => {
    const [phone, pad] = [await fresh("phone"), await fresh("pad")];
    for (const d of [phone, pad]) {
      await d.apply(PROPOSED);
      await d.boards.acceptBoard((await d.pages())[0]!.board.id);
    }
    const pages = await meet(phone, pad);
    expect(pages.map((page) => [page.state, page.entries.length])).toEqual([
      ["on", 2],
      ["on", 2],
    ]);
    await phone.boards.deleteBoard(pages[0]!.board.id);
    expect(await meet(phone, pad)).toMatchObject([{ board: { id: pages[1]!.board.id }, state: "on" }]);
  });

  it("stays whole where one device took it and the other declined it", async () => {
    const { phone, pad, id } = await both(false);
    await phone.boards.acceptBoard(id);
    await pad.boards.deleteBoard(id);
    const [page] = await meet(phone, pad);
    expect(page).toMatchObject({ state: "on" });
    expect(page?.entries).toHaveLength(2);
  });

  it("stays deleted whatever changed on a device that hadn't heard: a layout, a colour, Heute, Rückgängig", async () => {
    const work: ((d: Device, id: string) => Promise<unknown>)[] = [
      (d, id) => d.apply({ id, layout: { ...PAGE, id, title: "Neu" } }, NOON + 10 * MINUTE),
      (d, id) => d.boards.setBoardColour(id, "pink"),
      (d, id) => d.boards.setBoardOnToday(id, false),
      async (d, id) => {
        await d.apply({ id, layout: { ...PAGE, id, title: "Neu" } }, NOON + 10 * MINUTE);
        await d.undo();
      },
    ];
    for (const change of work) {
      const { phone, pad, id } = await both(true);
      await phone.boards.deleteBoard(id);
      await change(pad, id);
      expect(await meet(phone, pad)).toEqual([]);
    }
  });

  it("stays deleted where another device declined or changed the proposal it still showed", async () => {
    const { phone, pad, id } = await both(false);
    await phone.boards.acceptBoard(id);
    phone.later(MINUTE);
    await phone.boards.deleteBoard(id);
    pad.later(5 * MINUTE);
    await pad.boards.deleteBoard(id);
    expect(await meet(phone, pad)).toEqual([]);
  });

  it("gets the entries its assistant added to the proposal another device still showed, and none back that was deleted", async () => {
    const { phone, pad, id } = await both(false);
    await phone.boards.acceptBoard(id);
    const [first] = (await phone.pages())[0]!.entries;
    phone.later(MINUTE);
    await phone.boards.deleteBoardEntry(id, first!.id);
    await pad.apply({ id, entries: [{ ...ENTRY, date: "2026-11-14" }] }, NOON + 10 * MINUTE);
    const [page] = await meet(phone, pad);
    expect(page?.state).toBe("on");
    expect(page?.entries).toHaveLength(2);
    const late = page!.entries.find((entry) => entry.date === "2026-11-14")!;
    pad.later(MINUTE);
    await pad.boards.deleteBoardEntry(id, late.id);
    expect((await meet(phone, pad))[0]?.entries).toHaveLength(1);
    expect((await meet(phone, pad))[0]?.entries).toHaveLength(1);
  });

  it("keeps a colour from one and a layout from the other", async () => {
    const { phone, pad, id } = await both(true);
    await phone.boards.setBoardColour(id, "pink");
    await pad.apply({ id, layout: { ...PAGE, id, title: "Neu" } }, NOON + 10 * MINUTE);
    expect(await meet(phone, pad)).toMatchObject([{ board: { title: "Neu", color: "pink" }, state: "on" }]);
  });
});
