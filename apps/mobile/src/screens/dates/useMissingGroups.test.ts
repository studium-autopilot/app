import { expect, it, vi } from "vitest";
import { groupsPending } from "./useMissingGroups";

vi.mock("../../state/store", () => ({}));

type Given = Parameters<typeof groupsPending>[0];

const at = (
  stored: boolean,
  running: boolean,
  runs: number,
  {
    lastSuccessAt = null,
    ilias = null,
    log = [] as Given["refreshRuns"],
  }: { lastSuccessAt?: number | null; ilias?: number | null; log?: Given["refreshRuns"] } = {},
): Given => ({
  uniLogin: { state: "verified", stored, userName: null, pausedUntil: null, interactive: null },
  refresh: { running, runs, lastSuccessAt, feedsReadAt: { ilias, alma: null } },
  refreshRuns: log,
});
const central = { startedAt: 90, unreached: true as const };

it("waits for ILIAS's groups until the first refresh ends, and never without a login", () => {
  expect(groupsPending(at(true, false, 0))).toBe(true);
  expect(groupsPending(at(true, true, 1))).toBe(true);
  expect(groupsPending(at(true, false, 1))).toBe(false);
  expect(groupsPending(at(false, true, 1))).toBe(false);
});

it("doesn't take the first start's central fetch for that refresh, nor the feeds it reads first", () => {
  expect(groupsPending(at(true, true, 2, { lastSuccessAt: 100, log: [central] }))).toBe(true);
  expect(groupsPending(at(true, true, 2, { lastSuccessAt: 100, ilias: 210, log: [central] }))).toBe(true);
});

it("waits again after a first refresh that was stopped on the way", () => {
  const stopped = { startedAt: 200 };
  expect(groupsPending(at(true, true, 3, { lastSuccessAt: 100, ilias: 210, log: [stopped, central] }))).toBe(true);
});

it("never takes the question back in a later refresh, whatever it has read by then", () => {
  const first = { startedAt: 200 };
  expect(groupsPending(at(true, false, 0, { lastSuccessAt: 300, ilias: 210, log: [first, central] }))).toBe(false);
  expect(groupsPending(at(true, true, 3, { lastSuccessAt: 300, ilias: 410, log: [first, central] }))).toBe(false);
  // A log full of refreshes that reached nothing has dropped the first one.
  expect(groupsPending(at(true, true, 9, { lastSuccessAt: 300, ilias: 210, log: [central] }))).toBe(false);
});
