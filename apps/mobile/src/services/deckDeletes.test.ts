/** A deck an assistant deleted, once the rows of the student's other device merge, and Rückgängig after that. */
import { rowId, rowsToApply, type SyncRow } from "@studium-autopilot/core";
import { afterEach, describe, expect, it } from "vitest";
import { allRows, putSyncedRows, syncRow } from "../data/userRows";
import { restoreDecks } from "./deckDeletes";
import { writeRows } from "./rowWrite";
import { closeDevices, mathe, MINUTE, NOON } from "./testing/cardsDevice";

afterEach(closeDevices);

/**
 * The assistant deletes „Mathe“ at noon; this device applies it an hour later. At ten past twelve the student changed one row of
 * the deck on another device, which syncs after that.
 */
async function changedElsewhere(kind: "deck" | "note", change: Record<string, unknown>) {
  const m = await mathe();
  const key = kind === "deck" ? m.deck : await m.id("A");
  const row = (await syncRow(m.rt.db, kind, key)) as SyncRow;
  m.later(60 * MINUTE);
  const dropped = await m.drop(NOON);
  expect(await m.cards()).toEqual([]);
  const value = JSON.stringify({ ...(JSON.parse(row.value) as object), ...change });
  await writeRows(m.rt, async (tx) => {
    const held = new Map((await allRows(tx)).map((one): [string, SyncRow] => [rowId(one), one]));
    await putSyncedRows(tx, rowsToApply(held, [{ ...row, value, t: NOON + 10 * MINUTE, device: "other-device" }]));
  });
  m.later();
  const undo = async () => (await writeRows(m.rt, (tx, at) => restoreDecks(tx, at, dropped))).decks;
  return { ...m, undo };
}

describe("a deck an assistant deleted that the student changed on another device after it was sent", () => {
  it("keeps the card they edited, and Rückgängig brings the deck and the other cards back", async () => {
    const m = await changedElsewhere("note", { back: "meins" });
    expect([await m.deckNow(), await m.cards()]).toEqual([undefined, ["A=meins"]]);
    expect(await m.undo()).toBe(1);
    expect([(await m.deckNow())?.title, await m.cards()]).toEqual(["Mathe", ["A=meins", "B=b", "C=c"]]);
  });

  it("keeps the deck they renamed, and Rückgängig gives it its cards back", async () => {
    const m = await changedElsewhere("deck", { title: "Umbenannt" });
    expect([(await m.deckNow())?.title, await m.cards()]).toEqual(["Umbenannt", []]);
    expect(await m.undo()).toBe(1);
    expect([(await m.deckNow())?.title, await m.cards()]).toEqual(["Umbenannt", ["A=a", "B=b", "C=c"]]);
    expect(await m.undo()).toBe(0);
  });
});
