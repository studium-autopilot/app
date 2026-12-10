/**
 * What a sync's reads showed of the other devices' months is recorded wherever their read marks are (`carry.ts`, `runSync.ts`):
 * also in a sync that writes no copy (the space full, its own files waiting, a refusal partway). A file marked read isn't read
 * again, so a lack read and not recorded was never carried: the ratings it lacked stayed off that backend for good.
 */
import { afterEach, describe, expect, it } from "vitest";
import { encodeEventFile } from "@studium-autopilot/core";
import { carries, clock, closeWorlds, COPY, ids, NAME, PAD, rate, world } from "./testing/carryWorld";

const OTHER = "dOther0000001";

afterEach(closeWorlds);

describe("a lack read in a sync that writes no copy", () => {
  it("the space full: carried once there is room, without reading the file again", async () => {
    const w = await world([rate(PAD, 1), rate(PAD, 5)]);
    w.relay.put(PAD, NAME, encodeEventFile([rate(PAD, 1)]));
    w.relayConditions.full = () => true;
    await w.sync();
    expect(carries(w)).toEqual([]);
    w.relayConditions.full = () => false;
    clock.at += 5 * 60_000;
    await w.sync();
    expect([carries(w), ids(w.relay, PAD, COPY)]).toEqual([[`PUT ${PAD}/${COPY}`], [rate(PAD, 1).id, rate(PAD, 5).id]]);
    expect(w.sent.filter((one) => one === `GET ${PAD}/${NAME}`)).toHaveLength(1);
  });

  it("behind a refused write: the folders after it are carried once writes go again", async () => {
    const w = await world([rate(PAD, 1), rate(PAD, 5)]);
    w.icloud.put(OTHER, NAME, encodeEventFile([rate(OTHER, 1), rate(OTHER, 5)]));
    w.relay.put(PAD, NAME, encodeEventFile([rate(PAD, 1)]));
    w.relay.put(OTHER, NAME, encodeEventFile([rate(OTHER, 1)]));
    w.relayConditions.refused = () => "writes-paused";
    await w.sync();
    expect(carries(w)).toHaveLength(1);
    w.relayConditions.refused = () => null;
    clock.at += 5 * 60_000;
    await w.sync();
    expect(ids(w.relay, PAD, COPY)).toEqual([rate(PAD, 1).id, rate(PAD, 5).id]);
    expect(ids(w.relay, OTHER, COPY)).toEqual([rate(OTHER, 1).id, rate(OTHER, 5).id]);
    for (const device of [PAD, OTHER]) expect(w.sent.filter((one) => one === `GET ${device}/${NAME}`)).toHaveLength(1);
  });
});
