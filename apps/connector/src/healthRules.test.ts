/**
 * `healthRules.ts` against the Worker's own limits: each alert line's condition read from D1's state fires where the
 * Worker would refuse, and only there. `totals` keeps UTC day numbers, not dates: compared with a date the day's link count
 * never counted, and `links_today` could never fire.
 */
import { describe, expect, it } from "vitest";
import { FULL_BYTES, LINKS_PER_DAY, MAX_LINKS } from "../../../packages/connector/src/app/capacity";
import { BUDGETS } from "@studium-autopilot/relay/server";
import { FREE_LIMITS, judge, judgeAccount, judgeRelay, statusFindings, type AccountUsage, type Reading } from "./healthRules";
import { MONDAY_MS } from "./testing";

const LIMITS = { maxLinks: MAX_LINKS, linksPerDay: LINKS_PER_DAY, fullBytes: FULL_BYTES, writesPerDay: 100_000, readsPerDay: 5_000_000 };
const TODAY = Math.floor(MONDAY_MS / 86_400_000);

const quiet: Reading = {
  totals: { links: 1, links_today: 1, link_day: TODAY, links_counted: 1 },
  sizeAfter: 200_000,
  secrets: ["INVITE", "PEPPER"],
  usage: { rowsWritten: 300, rowsRead: 9_000 },
  expectLinks: null,
  now: MONDAY_MS,
};
const names = (reading: Partial<Reading>) => {
  const { alerts, warnings } = judge({ ...quiet, ...reading }, LIMITS);
  return { alerts: alerts.map((one) => one.name), warnings: warnings.map((one) => one.name) };
};

describe("health rules", () => {
  it("say nothing about a quiet connector", () => {
    expect(names({})).toEqual({ alerts: [], warnings: [] });
  });

  it("links_today fires at the day's cap of today's UTC day only, and warns at 80 %", () => {
    expect(names({ totals: { ...quiet.totals, links_today: LINKS_PER_DAY } }).alerts).toEqual(["links_today"]);
    expect(names({ totals: { ...quiet.totals, links_today: LINKS_PER_DAY, link_day: TODAY - 1 } }).alerts).toEqual([]);
    expect(names({ totals: { ...quiet.totals, links_today: 0.8 * LINKS_PER_DAY } }).warnings).toEqual(["links_today_filling"]);
  });

  it("connector_full fires at the bytes or the links where new links stop", () => {
    expect(names({ sizeAfter: FULL_BYTES }).alerts).toEqual(["connector_full"]);
    expect(names({ sizeAfter: FULL_BYTES - 1 }).warnings).toEqual(["connector_filling"]);
    expect(names({ totals: { ...quiet.totals, links: MAX_LINKS, links_counted: MAX_LINKS } }).alerts).toEqual(["connector_full"]);
  });

  it("size_unknown fires when D1 reports no size_after, except on a local run that reads no secrets", () => {
    expect(names({ sizeAfter: null }).alerts).toEqual(["size_unknown"]);
    expect(names({ sizeAfter: null, secrets: null, usage: null }).alerts).toEqual([]);
  });

  it("a missing secret, a link nobody expected and D1's day running out each fire", () => {
    expect(names({ secrets: ["PEPPER"] }).alerts).toEqual(["invite_unset"]);
    expect(names({ secrets: [] }).alerts).toEqual(["invite_unset", "pepper_unset"]);
    expect(names({ expectLinks: 0 }).alerts).toEqual(["unexpected_links"]);
    // The deploy script expects the links counted before its e2e: Philip's demo link is no alert.
    expect(names({ expectLinks: 1 }).alerts).toEqual([]);
    expect(names({ usage: { rowsWritten: 80_000, rowsRead: 9_000 } }).alerts).toEqual(["writes_near_limit"]);
    expect(names({ usage: { rowsWritten: 0, rowsRead: 4_000_000 } }).alerts).toEqual(["reads_near_limit"]);
    expect(names({ totals: { ...quiet.totals, links_counted: 2 } }).warnings).toEqual(["links_count_drift"]);
  });

  // `wrangler d1 info` exits 0 with every 24-hour count at 0 when Cloudflare's analytics refuse the login (HTTP 200 with errors,
  // or 403), and the write and read checks then passed for ever. The hourly sweep reads the totals row, so a live connector
  // never reads nothing in a day.
  it("a day without a read means the analytics didn't answer, so D1's day is unreadable, not quiet", () => {
    expect(names({ usage: { rowsWritten: 0, rowsRead: 0 } })).toEqual({ alerts: [], warnings: ["usage_unreadable"] });
    expect(names({ usage: { rowsWritten: 95_000, rowsRead: 0 } })).toEqual({ alerts: [], warnings: ["usage_unreadable"] });
    expect(names({ usage: { rowsWritten: 0, rowsRead: 1 } })).toEqual({ alerts: [], warnings: [] });
  });
});

describe("android-key's status list", () => {
  const DAY = 86_400_000;
  const stale = (checkedAt: number | null, now: number) => statusFindings(checkedAt, now, 3 * DAY, 14 * DAY);

  it("is stale 3 days after its last successful check, with its age in whole days and when the kind goes off", () => {
    expect(stale(MONDAY_MS, MONDAY_MS + 3 * DAY - 1)).toEqual([]);
    expect(stale(MONDAY_MS, MONDAY_MS + 3 * DAY)).toEqual([{ name: "attest_status_stale", days: 3, off_after_days: 14 }]);
    expect(stale(MONDAY_MS, MONDAY_MS + 15 * DAY + 5)).toEqual([{ name: "attest_status_stale", days: 15, off_after_days: 14 }]);
  });

  it("is stale when it was never checked", () => {
    expect(stale(null, MONDAY_MS)).toEqual([{ name: "attest_status_stale", off_after_days: 14 }]);
  });
});

describe("the relay's rules", () => {
  const idle: AccountUsage = { requests: 0, d1RowsRead: 0, d1RowsWritten: 0, d1Bytes: 0, d1DatabaseBytes: 0, r2Bytes: 0, r2ClassA: 0, r2ClassB: 0 };
  const at = (key: keyof AccountUsage, share: number): AccountUsage => ({ ...idle, [key]: share * FREE_LIMITS[key] });
  const NOON = Date.UTC(2026, 11, 2, 12, 0);

  it("layer 2: free_half at half of any shared limit, with its projection to 00:00 UTC and the relay's share", () => {
    expect(judgeAccount(idle, FREE_LIMITS, NOON, null)).toEqual({ findings: [], step: 0, reasons: [] });
    const { findings } = judgeAccount({ ...at("requests", 0.5), r2Bytes: 6_000_000_000 }, FREE_LIMITS, NOON, { requests: 9_000 });
    expect(findings).toEqual([
      { name: "free_half", requests: 50_000, requests_limit: 100_000, requests_projected: 100_000, relay_requests: 9_000, r2_bytes: 6_000_000_000, r2_bytes_limit: 10_000_000_000 },
    ]);
    expect(judgeAccount(at("d1RowsWritten", 0.49), FREE_LIMITS, NOON, null).findings).toEqual([]);
  });

  it.each<[keyof AccountUsage, number, number]>([
    ["requests", 0.69, 0],
    ["requests", 0.7, 1],
    ["r2ClassB", 0.85, 2],
    ["d1Bytes", 0.99, 2],
    // One database near D1's 500 MB stops its writes, however small the account's total.
    ["d1DatabaseBytes", 0.86, 2],
    ["r2Bytes", 0.99, 2],
    ["requests", 0.95, 3],
    ["d1RowsRead", 0.95, 3],
    ["d1RowsWritten", 0.95, 3],
  ])("layer 2: %s at %s of the free limit sets step %i", (key, share, step) => {
    expect(judgeAccount(at(key, share), FREE_LIMITS, NOON, null).step).toBe(step);
  });

  it("layer 1: relay_budget_half at half of a budget, relay_creations_day at half the creations, and the step in force", () => {
    const counts = { requests: 0, unauthenticated: 0, rowsWritten: 0, rowsRead: 0, classA: 0, classB: 0, bytes: 0, creations: 0 };
    const budgets = { ...BUDGETS };
    expect(judgeRelay({ counts, budgets, step: 0, reasons: "" })).toEqual([]);
    expect(judgeRelay({ counts: { ...counts, rowsWritten: 15_000, unauthenticated: 2_500 }, budgets, step: 0, reasons: "" })).toEqual([
      { name: "relay_budget_half", unauthenticated: 2_500, unauthenticated_budget: 5_000, rowsWritten: 15_000, rowsWritten_budget: 30_000 },
    ]);
    expect(judgeRelay({ counts: { ...counts, creations: 25 }, budgets, step: 0, reasons: "" })).toEqual([{ name: "relay_creations_day", creations: 25, budget: 50 }]);
    expect(judgeRelay({ counts, budgets, step: 2, reasons: "rowsWritten" })).toEqual([{ name: "relay_writes_paused", step: 2, reasons: "rowsWritten" }]);
  });
});
