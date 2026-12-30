import { expect, it } from "vitest";
import { AUTH_PROBES, authProbes } from "./probes";

it("forgets a credential that is no device's any more, so it falls under the cap like any other", () => {
  const probes = authProbes();
  probes.settled("device", true, 0);
  for (let i = 0; i < AUTH_PROBES.perMinute; i++) probes.settled(`forged ${i}`, false, 0);
  expect([probes.allowed("device", 1), probes.allowed("forged", 1)]).toEqual([true, false]);
  probes.settled("device", false, 1);
  expect(probes.allowed("device", 2)).toBe(false);
});
