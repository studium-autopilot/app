/** An own event changed on two devices apart from each other: its category on one, its day and times on the other. */
import { afterEach, expect, it } from "vitest";
import { mergeRows } from "@studium-autopilot/core";
import { ownEventOf } from "../data/rowShapes";
import { allRows, putSyncedRows } from "../data/userRows";
import type { OwnEventInput } from "../state/store";
import { writeRows } from "./rowWrite";
import type { Runtime } from "./runtime";
import { saveOwnEvent } from "./studyActions";
import { closeRuntime, raceDevice } from "./sync/testing/hookedRuntime";

const open: Runtime[] = [];
afterEach(async () => {
  for (const rt of open.splice(0)) await closeRuntime(rt);
});

it("a deadline made here keeps the day and time it was moved to there", async () => {
  let now = Date.UTC(2026, 10, 16, 13);
  const clock = { now: () => now };
  const [phone, pc] = [(await raceDevice(21, clock)).rt, (await raceDevice(22, clock)).rt];
  open.push(phone, pc);
  const talk: OwnEventInput = { title: "Referat", category: "event", start: "2026-11-20", startMinute: 600, note: "" };
  const id = await saveOwnEvent(phone, null, { ...talk, endMinute: 690 });
  const rows = await allRows(phone.db);
  await writeRows(pc, (tx) => putSyncedRows(tx, rows));
  now += 1_000;
  await saveOwnEvent(pc, id, { ...talk, start: "2026-11-27", startMinute: 840, endMinute: 930 });
  now += 1_000;
  await saveOwnEvent(phone, id, { ...talk, category: "deadline" });
  const met = mergeRows(await allRows(phone.db), await allRows(pc.db)).get(`ownEvent\u0000${id}`)!;
  const event = ownEventOf(JSON.parse(met.value));
  expect(event).toMatchObject({ category: "deadline", start: "2026-11-27", startMinute: 840 });
  expect(event).not.toHaveProperty("endMinute");
});
