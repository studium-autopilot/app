/**
 * The cross-platform matrix, data by device combination (the design's §5.2 and §5.7): every pair of kinds, two of a kind too.
 * Each device edits rows (a to-do, a profile field, a module's grade), acknowledges a document, rates twice and takes one rating
 * back; the second deletes the first start's to-do. A pair that shares no backend (the iPad on iCloud alone and a relay-only
 * device) syncs through an iPhone on both, which edits too. Rows bridge between the backends today; ratings wait for U-carry.
 * And where the events end up on each backend: once, in their own device's month file.
 */
import { describe, expect, it } from "vitest";
import { allEvents } from "../../../data/learningRepo";
import { copiesOf, counted, icloudFiles, relayFiles } from "./testing/files";
import { ALL_KINDS, fleet, KINDS, type DeviceKind, type Fleet } from "./testing/fleet";
import { madeBy, play, sameRows, share, type Played } from "./testing/scenario";
import { because, target, type Unit } from "./testing/units";

const pairs: [DeviceKind, DeviceKind][] = ALL_KINDS.flatMap((a, at) => ALL_KINDS.slice(at).map((b): [DeviceKind, DeviceKind] => [a, b]));

for (const [a, b] of pairs) describe(`${KINDS[a].name} with ${KINDS[b].name}`, () => {
  const bridged = !share(a, b);
  const kinds: DeviceKind[] = bridged ? [a, "iphone-both", b] : [a, b];
  const units: Unit[] = bridged ? ["U-carry"] : [];
  let played: Played | null = null;
  const got = () => {
    if (!played) throw new Error("the pair's run failed: see its first case");
    return played;
  };
  const [first, second] = [KINDS[a].label, a === b ? `${KINDS[b].label} 2` : KINDS[b].label];

  it(`sync${bridged ? " through an iPhone on both" : ""} until nothing changes`, async () => {
    const f = await fleet();
    try {
      played = await play(f, kinds);
    } finally {
      await f.close();
    }
    expect(played.end.rounds).toBeLessThan(6);
  });

  it("hold the same rows, profile fields, grades, acknowledgments and the deletion", () => {
    const { rows } = sameRows(got());
    const profile = JSON.parse(rows.find((row) => row.kind === "profile")!.value) as Record<string, unknown>;
    expect([profile.firstName, profile.targetGrade]).toEqual(["Alex", 1.7]);
    expect(rows.filter((row) => row.kind === "module").map((row) => JSON.parse(row.value).grade)).toEqual(kinds.map((_, at) => 1 + (at % 4) * 0.3));
    expect(rows.filter((row) => row.kind === "todo" && row.deleted)).toHaveLength(1);
  });

  target(units, `${first}'s and ${second}'s ratings and undos reach each other, and their cards are the same`, () => {
    const { end } = got();
    for (const [holder, origin] of [[first, second], [second, first]] as const) {
      const holds = new Set(end.held.get(holder)!.events);
      for (const id of madeBy(got(), origin)) expect(holds.has(id), because(units, `${holder} holds ${origin}'s ${id}`)).toBe(true);
    }
    expect(end.held.get(first)!.cards, because(units, `${first}'s and ${second}'s cards`)).toEqual(end.held.get(second)!.cards);
  });
});

describe("two iPhones on both backends and an Android", () => {
  let f: Fleet | null = null;
  let result: { icloud: ReturnType<typeof copiesOf>; relay: ReturnType<typeof copiesOf> } | null = null;
  const got = () => {
    if (!result) throw new Error("the run failed: see its first case");
    return result;
  };

  it("sync until nothing changes, every rating on every device", async () => {
    f = await fleet();
    try {
      const played = await play(f, ["iphone-both", "iphone-both", "android"]);
      const all = [...new Set([...played.end.held.values()].flatMap((one) => one.events))];
      for (const one of played.end.held.values()) expect(one.events).toHaveLength(all.length);
      const events = await allEvents(f.devices[0]!.rt.db);
      result = { icloud: copiesOf(icloudFiles(f), events), relay: copiesOf(await relayFiles(f.devices[0]!), events) };
    } finally {
      await f.close();
    }
  });

  it("the relay holds each rating once, in its own device's month file", () => {
    expect(counted(got().relay)).toEqual({ missing: 0, doubled: 0, misplaced: 0 });
  });

  target(["U-carry"], "iCloud holds each rating once, in its own device's month file: the Android's too", () => {
    expect(counted(got().icloud), because(["U-carry"], "the Android's ratings on iCloud")).toEqual({ missing: 0, doubled: 0, misplaced: 0 });
  });
});
