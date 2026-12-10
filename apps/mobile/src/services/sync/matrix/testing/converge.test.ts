import { afterEach, describe, expect, it } from "vitest";
import * as study from "../../../studyActions";
import { converge, days } from "./converge";
import { fleet, type Device, type Fleet } from "./fleet";

const DAY = 86_400_000;

let open: Fleet | null = null;
afterEach(async () => {
  await open?.close();
  open = null;
});

/** An iPad whose every sync, or only its first of each day (`daily`), comes with a new to-do: its file changes each time. */
async function restless(daily: boolean): Promise<{ f: Fleet; ipad: Device }> {
  const f = (open = await fleet());
  const ipad = await f.add("ipad-icloud");
  const sync = ipad.sync;
  let lastDay: number | null = null;
  ipad.sync = async () => {
    const day = Math.floor(f.world.clock.now() / DAY);
    if (!daily || day !== lastDay) await study.addTodo(ipad.rt, { text: `Neu ${f.world.clock.now()}` });
    lastDay = day;
    return sync();
  };
  return { f, ipad };
}

describe("a fleet that never settles fails loudly", () => {
  it("converge throws at its last round, naming what still changed", async () => {
    const { f } = await restless(false);
    await expect(converge(f, 3)).rejects.toThrow("the fleet didn't settle in 3 rounds: round 3 still changed iPad, the files on the backends");
  });

  it("days throws at its last day", async () => {
    const { f } = await restless(true);
    await expect(days(f, 3)).rejects.toThrow("the fleet didn't settle in 3 days: day 3 still changed the files on the backends");
  });

  it("a fleet that settles: converge and days return", async () => {
    const f = (open = await fleet());
    await f.add("ipad-icloud");
    expect((await converge(f, 3)).rounds).toBeLessThanOrEqual(3);
    expect((await days(f, 3)).days).toBeLessThanOrEqual(3);
  });
});
