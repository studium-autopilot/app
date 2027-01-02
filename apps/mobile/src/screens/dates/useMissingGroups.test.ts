import { expect, it, vi } from "vitest";
import { groupsPending } from "./useMissingGroups";

vi.mock("../../state/store", () => ({}));

const at = (stored: boolean, running: boolean, runs: number) => ({
  uniLogin: { state: "verified" as const, stored, userName: null, pausedUntil: null, interactive: null },
  refresh: { running, runs },
});

it("waits for ILIAS's groups through the first refresh only, and never without a login", () => {
  expect(groupsPending(at(true, false, 0), 0)).toBe(true);
  expect(groupsPending(at(true, true, 1), 0)).toBe(true);
  expect(groupsPending(at(true, false, 1), 0)).toBe(false);
  expect(groupsPending(at(true, true, 2), 3)).toBe(false);
  expect(groupsPending(at(false, true, 1), 0)).toBe(false);
});
