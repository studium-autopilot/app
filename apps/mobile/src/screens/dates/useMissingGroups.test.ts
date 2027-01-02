import { expect, it, vi } from "vitest";
import type { RefreshRun } from "../../state/connections";
import { groupsPending } from "./useMissingGroups";

vi.mock("../../state/store", () => ({}));

const at = (stored: boolean, running: boolean, runs: number, documentsReadAt: number | null = null, ended = 0) => ({
  uniLogin: { state: "verified" as const, stored, userName: null, pausedUntil: null, interactive: null },
  refresh: { running, runs, documentsReadAt },
  refreshRuns: Array.from({ length: ended }, () => ({}) as RefreshRun),
});

it("waits for ILIAS's groups until the first refresh ends, and never without a login", () => {
  expect(groupsPending(at(true, false, 0))).toBe(true);
  expect(groupsPending(at(true, true, 1))).toBe(true);
  expect(groupsPending(at(true, false, 1))).toBe(false);
  expect(groupsPending(at(false, true, 1))).toBe(false);
});

it("never takes the question back once ILIAS was read, in this launch or an earlier one", () => {
  expect(groupsPending(at(true, false, 0, 1_000))).toBe(false);
  expect(groupsPending(at(true, true, 2, 1_000))).toBe(false);
});

it("asks at a launch that starts no refresh, once one of an earlier launch ended without ILIAS", () => {
  expect(groupsPending(at(true, false, 0, null, 1))).toBe(false);
  expect(groupsPending(at(true, true, 0, null, 1))).toBe(true);
});
