/**
 * The cross-platform matrix (the design's §5.1): each device kind starts the student's sync, and the other three join in every
 * order, the relay ones by a code a member shows. The relay space is made by the first device that has the relay, through its own
 * gate; where that gate isn't here yet, through the fake's invite gate as a stand-in, so the sync is tested whatever the gate
 * (gates are tested in their own units). Then every device edits, rates and takes a rating back, one deletes the first start's
 * to-do, and they sync until nothing changes.
 */
import { describe, expect, it } from "vitest";
import { ALL_KINDS, fleet, KINDS, type DeviceKind } from "./testing/fleet";
import { madeBy, play, share, type Played } from "./testing/scenario";
import { because, target } from "./testing/units";

const permutations = <T>(items: readonly T[]): T[][] =>
  items.length <= 1 ? [[...items]] : items.flatMap((item, at) => permutations(items.filter((_, other) => other !== at)).map((rest) => [item, ...rest]));

async function run(kinds: readonly DeviceKind[]): Promise<Played> {
  const f = await fleet();
  try {
    return await play(f, kinds);
  } finally {
    await f.close();
  }
}

for (const creator of ALL_KINDS) {
  describe(`${KINDS[creator].name} starts`, () => {
    for (const joiners of permutations(ALL_KINDS.filter((kind) => kind !== creator))) {
      describe(`then ${joiners.map((kind) => KINDS[kind].label).join(", ")} join`, () => {
        let result: Played | null = null;
        const got = (): Played => {
          if (!result) throw new Error("the order's run failed: see its first case");
          return result;
        };

        it("every device joins and syncs without a problem", async () => {
          result = await run([creator, ...joiners]);
          const problems = [...result.end.outcomes.keys()].map((name) => [name, result!.end.outcomes.get(name)]);
          expect(problems.flatMap(([, outcomes]) => Object.values(outcomes ?? {}).map((outcome) => outcome?.kind))).not.toContain("unavailable");
          expect(result.end.rounds).toBeLessThan(6);
        });

        // Which device makes the relay space depends on the order: the first one with the relay.
        const makerKind = [creator, ...joiners].find((kind) => KINDS[kind].relay)!;
        const units = KINDS[makerKind].creates;
        target(units, `${KINDS[makerKind].name} makes the relay space through its own gate`, () => {
          expect(got().maker?.started.ownGate, because(units, `${KINDS[makerKind].name}'s own gate refused`)).toBe("ok");
        });

        it("rows, profile fields, acknowledgments and the deletion are the same on every device", () => {
          const { end, edited } = got();
          const [first, ...rest] = [...end.held.values()];
          for (const other of rest) expect([other.rows, other.seen]).toEqual([first!.rows, first!.seen]);
          const texts = (first!.rows as { kind: string; value: string; deleted: number }[])
            .filter((row) => row.kind === "todo" && !row.deleted)
            .map((row) => (JSON.parse(row.value) as { text: string }).text);
          expect(texts.sort()).toEqual([...edited.values()].map((one) => one.todo).sort());
          const profile = JSON.parse((first!.rows as { kind: string; value: string }[]).find((row) => row.kind === "profile")!.value) as Record<string, unknown>;
          expect([profile.firstName, profile.targetGrade, profile.studyStart]).toEqual(["Alexandra", 1.7, "WS 2024/25"]);
          expect(first!.seen).toHaveLength(4);
        });

        it("each rating reaches every device that shares a backend with the one that made it", () => {
          const { end, devices } = got();
          for (const device of devices) {
            const holds = new Set(end.held.get(device.name)!.events);
            for (const origin of devices.filter((other) => share(device.kind, other.kind))) {
              for (const id of madeBy(got(), origin.name)) expect(holds.has(id), `${device.name} holds ${origin.name}'s ${id}`).toBe(true);
            }
          }
        });

        target(["U-carry"], "every rating and undo reaches every device, and every card is the same everywhere", () => {
          const { end, devices } = got();
          const all = [...new Set([...end.held.values()].flatMap((one) => one.events))].sort();
          for (const device of devices) {
            const mine = end.held.get(device.name)!;
            expect(mine.events, because(["U-carry"], `${device.name} holds every rating`)).toEqual(all);
            expect(mine.cards, because(["U-carry"], `${device.name}'s cards`)).toEqual(end.held.get(devices[0]!.name)!.cards);
          }
        });
      });
    }
  });
}
