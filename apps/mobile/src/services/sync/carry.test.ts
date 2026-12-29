import { afterEach, describe, expect, it } from "vitest";
import { decodeEventFile, encodeEventFile } from "@studium-autopilot/core";
import { runSync, setSync } from "./runSync";
import { markOf } from "./syncFiles";
import {
  carries,
  clock,
  closeWorlds,
  COPY,
  counted,
  held,
  HOUR,
  ids,
  NAME,
  PAD,
  rate,
  world,
  type World,
} from "./testing/carryWorld";

afterEach(closeWorlds);

describe("carrying another device's month file", () => {
  it("rule 4: writes its copy where a complete listing lacks the folder's month, once; the next syncs neither read nor write it", async () => {
    const w = await world();
    await w.sync();
    expect([ids(w.relay, PAD, COPY), ids(w.relay)]).toEqual([[rate(PAD, 1).id], null]);
    expect(carries(w)).toEqual([`PUT ${PAD}/${COPY}`]);
    const mark = markOf({ device: PAD, name: COPY });
    expect(w.rt.device.relay.carried?.[mark]).toEqual({
      version: w.rt.device.relay.read[mark],
      count: 1,
      licensed: true,
    });
    w.sent.length = 0;
    await w.sync();
    expect(w.sent.filter((one) => one.includes(PAD))).toEqual([]);
  });

  it("rule 1: a copy read whole that lacks some of what this device holds gets the union, its own line kept on an id both hold", async () => {
    const w = await world([rate(PAD, 1), rate(PAD, 2)]);
    w.relay.put(PAD, COPY, encodeEventFile([rate(PAD, 1, clock.at - HOUR, 2000), rate(PAD, 3)]));
    await w.sync();
    const file = decodeEventFile(w.relay.files.get(`${PAD}/${COPY}`)!.text);
    expect(file.kind === "ok" ? file.events : null).toEqual([
      rate(PAD, 1, clock.at - HOUR, 2000),
      rate(PAD, 2),
      rate(PAD, 3),
    ]);
    expect(w.sent.filter((one) => one.includes(PAD))).toEqual([`GET ${PAD}/${COPY}`, `PUT ${PAD}/${COPY}`]);
  });

  it("an own file read whole that lacks some of what this device holds stays as it is: the copy beside it gets what this device holds", async () => {
    const w = await world([rate(PAD, 1), rate(PAD, 2)]);
    w.relay.put(PAD, NAME, encodeEventFile([rate(PAD, 1), rate(PAD, 3)]));
    const own = w.relay.files.get(`${PAD}/${NAME}`)!.version;
    await w.sync();
    expect(w.relay.files.get(`${PAD}/${NAME}`)!.version).toBe(own);
    expect(ids(w.relay, PAD, COPY)).toEqual([rate(PAD, 1).id, rate(PAD, 2).id, rate(PAD, 3).id]);
    expect(held(w.relay)).toEqual([1, 2, 3].map((seq) => rate(PAD, seq).id));
  });

  it("leaves the sync incomplete when a copy didn't go through, so it is tried again soon, never when a guard held it back", async () => {
    const run = async (w: World, carried: boolean) => {
      await w.sync({ carry: false });
      const relay = counted(w);
      const write: typeof relay.write = async (device, name, text) =>
        device === PAD && !carried ? { kind: "failed" } : relay.write(device, name, text);
      const done = await runSync(w.rt, { ...relay, write }, null, "relay");
      return done.kind === "synced" && done.complete;
    };
    const w = await world();
    expect([await run(w, false), ids(w.relay, PAD, COPY)]).toEqual([false, null]);
    expect([await run(w, true), ids(w.relay, PAD, COPY)]).toEqual([true, [rate(PAD, 1).id]]);
    // Alone in the space, nothing is carried on purpose.
    const lone = await world([rate(PAD, 1)], 1);
    expect([await run(lone, false), carries(lone)]).toEqual([true, []]);
  });

  it("reads a copy again soon that a growth found unlicensed, and says when a guard lets the next one go", async () => {
    const w = await world([rate(PAD, 1)]);
    const relaySync = async () => {
      await runSync(w.rt, w.icloud.backend());
      const done = await runSync(w.rt, counted(w), null, "relay");
      return done.kind === "synced" ? { complete: done.complete, due: done.due } : done.kind;
    };
    // The copy holds an event this device lacks, so it can't be replaced by what this device holds.
    w.relay.put(PAD, COPY, encodeEventFile([rate(PAD, 1), rate(PAD, 9)]));
    expect(await relaySync()).toEqual({ complete: true, due: null });
    const grown = (upTo: number) =>
      w.icloud.put(PAD, NAME, encodeEventFile(Array.from({ length: upTo }, (_, i) => rate(PAD, i + 1))));
    w.rt.device.relay.carried![markOf({ device: PAD, name: COPY })]!.licensed = false;
    grown(2);
    expect(await relaySync()).toEqual({ complete: false, due: null });
    expect(await relaySync()).toEqual({ complete: true, due: null });
    expect(ids(w.relay, PAD, COPY)).toEqual([1, 2, 9].map((seq) => rate(PAD, seq).id));

    // Within the hour after that write the next one waits, and the sync says until when; a clock set back doesn't stretch it.
    const wrote = clock.at;
    clock.at += 10 * 60_000;
    grown(3);
    expect(await relaySync()).toEqual({ complete: true, due: wrote + HOUR });
    expect(ids(w.relay, PAD, COPY)).not.toContain(rate(PAD, 3).id);
    clock.at = wrote + HOUR;
    expect(await relaySync()).toEqual({ complete: true, due: null });
    expect(ids(w.relay, PAD, COPY)).toContain(rate(PAD, 3).id);
  });

  it("never writes a file cut at the sync's time, when carry is off, or on one backend alone", async () => {
    const w = await world();
    w.relay.put(PAD, COPY, encodeEventFile([rate(PAD, 3)]));
    await w.sync({ until: clock.at });
    expect(w.sent).toEqual([]);
    expect(ids(w.relay, PAD, COPY)).toEqual([rate(PAD, 3).id]);

    const w2 = await world();
    await w2.sync({ carry: false });
    expect([ids(w2.relay), ids(w2.relay, PAD, COPY)]).toEqual([null, null]);

    const w3 = await world();
    await setSync(w3.rt, "relay", { on: false });
    await w3.sync();
    expect(w3.sent).toEqual([]);
  });
});
