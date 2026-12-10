import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_PROGRAMME, fieldVersions, PROGRAMMES } from "@studium-autopilot/core";
import { profileRow } from "../data/profileRow";
import type { Runtime } from "./runtime";
import * as study from "./studyActions";
import { closeRuntime, raceDevice } from "./sync/testing/hookedRuntime";

const T0 = Date.UTC(2026, 10, 16, 13, 0);

const runtimes: Runtime[] = [];
afterEach(async () => {
  for (const rt of runtimes.splice(0)) await closeRuntime(rt);
});

describe("the profile's programme and track", () => {
  it("are written together, also when only one of them changes, so a merge never pairs one device's programme with another's track", async () => {
    const { rt } = await raceDevice(11, { now: () => T0 });
    runtimes.push(rt);
    const master = PROGRAMMES.find((programme) => programme.id !== DEFAULT_PROGRAMME)!.id;
    const stamps = async () => {
      const { fields } = fieldVersions((await profileRow(rt.db))!);
      return ["programme", "track"].map((name) => fields.find((field) => field.field === name)?.t);
    };
    await study.writeProfile(rt, { programme: master }, "edit");
    const [first] = await stamps();
    await study.writeProfile(rt, { track: "open" }, "edit");
    const [programme, track] = await stamps();
    expect([programme, track]).toEqual([track, expect.any(Number)]);
    expect(programme).toBeGreaterThan(first ?? Infinity);
    expect(rt.user.profile.programme).toBe(master);
  });
});
