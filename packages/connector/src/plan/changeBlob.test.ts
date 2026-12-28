/** Plan change schema validation, sealing under K, cross-purpose isolation, and inflate cap. */
import { describe, expect, it } from "vitest";
import { isModuleCode, readSentDeck } from "@studium-autopilot/core";
import { MAX_SEALED_PLAN_BYTES } from "../client/contract";
import { openDeck, sealDeck } from "../inbox/deckBlob";
import { deckPayload } from "../inbox/deckPayload";
import { openSnapshot } from "../snapshotBlob";
import { nodePlatform } from "../testing";
import { openPlanChange, sealPackedChange, sealPlanChange } from "./changeBlob";
import { readPlanChange, type PlanChange } from "./planChange";

const platform = nodePlatform();
const key = new Uint8Array(32).fill(5);
const LINK = "link-aaaaaaaaaaaaaaaaaa";
const ENTRY = "plan-bbbbbbbbbbbbbbbbbb";
const TICKS: PlanChange = {
  v: 1,
  module: "E101",
  semester: "WS 2026/27",
  understood: ["3", "3/3.1"],
  notUnderstood: ["k7f3/p2x9"],
  share: 60,
};

describe("plan change sealing and validation", () => {
  it("normalises valid changes and rejects malformed payloads", () => {
    expect(
      readPlanChange({
        share: 60,
        notUnderstood: ["k7f3/p2x9"],
        understood: ["3", "3/3.1"],
        semester: "WS 2026/27",
        module: "E101",
        v: 1,
      }),
    ).toEqual(TICKS);
    for (const bad of [
      null,
      { v: 1 },
      { ...TICKS, v: 2 },
      { ...TICKS, extra: 1 },
      { ...TICKS, understood: ["3", "3"] },
      { ...TICKS, notUnderstood: ["3"] },
      { v: 1, share: 75 },
    ]) {
      expect(readPlanChange(bad)).toBeNull();
    }
  });

  it("takes a change for a module whose code is of a form the app's build doesn't know (a newer server or device)", () => {
    const newer: PlanChange = { ...TICKS, module: "NEU-B 7.IIa" };
    expect(isModuleCode("NEU-B 7.IIa")).toBe(false);
    expect(readPlanChange(JSON.parse(JSON.stringify(newer)))).toEqual(newer);
    expect(readPlanChange({ ...TICKS, module: "NEU-B\n7" })).toBeNull();
  });

  it("binds sealed blobs to key, link, entry and purpose, and enforces the 256 KB inflate cap", async () => {
    const blob = await sealPlanChange(platform, key, LINK, ENTRY, TICKS);
    expect(await openPlanChange(platform, key, LINK, ENTRY, blob)).toEqual({
      kind: "ok",
      change: TICKS,
      json: JSON.stringify(TICKS),
    });
    expect((await openPlanChange(platform, key, "link-other", ENTRY, blob)).kind).toBe("undecryptable");
    expect((await openPlanChange(platform, key, LINK, "plan-other", blob)).kind).toBe("undecryptable");
    expect((await openPlanChange(platform, new Uint8Array(32).fill(6), LINK, ENTRY, blob)).kind).toBe("undecryptable");
    const flipped = blob.slice();
    flipped[flipped.length - 1] = (flipped[flipped.length - 1] as number) ^ 1;
    expect((await openPlanChange(platform, key, LINK, ENTRY, flipped)).kind).toBe("undecryptable");

    // Cross-purpose isolation: cannot open as deck or snapshot, nor deck as plan change.
    const read = readSentDeck("Haus :: house");
    if (read.kind !== "deck") throw new Error(read.kind);
    const deck = await sealDeck(platform, key, LINK, ENTRY, deckPayload("V", null, read.notes, read.kept));
    expect((await openDeck(platform, key, LINK, ENTRY, blob)).kind).toBe("undecryptable");
    expect((await openSnapshot(platform, key, LINK, blob)).kind).toBe("undecryptable");
    expect((await openPlanChange(platform, key, LINK, ENTRY, deck)).kind).toBe("undecryptable");

    const invalid = await sealPlanChange(platform, key, LINK, ENTRY, { ...TICKS, share: 75 } as unknown as PlanChange);
    expect((await openPlanChange(platform, key, LINK, ENTRY, invalid)).kind).toBe("invalid");

    const limit = 256 * 1024;
    const past = await sealPackedChange(
      platform,
      key,
      LINK,
      ENTRY,
      await platform.gzip(platform.utf8Encode('{"v":1,"share":60}'.padEnd(limit + 1, " "))),
    );
    expect(past.length).toBeLessThan(MAX_SEALED_PLAN_BYTES);
    expect(await openPlanChange(platform, key, LINK, ENTRY, past)).toEqual({ kind: "too-large" });
  });
});
