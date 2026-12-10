/**
 * The Worker's hourly and daily check on Miniflare's D1: a quiet connector mails once per version that the channel works and
 * then nothing; a condition `health.mjs` would report is mailed once a UTC day while it holds; a missing pepper is found though
 * no connector runs without it; the weekly mail goes once from the runs of Berlin's Monday, a failed send made up that day;
 * while D1 refuses, each hourly run mails, the daily one doesn't, so 24 a day at most.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { runHealthCheck, type CheckInput } from "./alertCheck";
import { d1AlertGate } from "./alertGate";
import { deliver, type MailDeps, type SendEmail } from "./alertMail";
import type { D1Database } from "./d1Store";
import { MONDAY_MS, testDatabase } from "./testing";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
type Sent = Parameters<SendEmail["send"]>[0];

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(async () => {
  await db.prepare("DELETE FROM alert_mail").run();
  await db.prepare("UPDATE totals SET links = 0, links_today = 0, link_day = 0").run();
});

/** Tuesday 17 November 2026, 14:02 in Berlin: a day whose runs don't offer the weekly mail. */
const TUESDAY_MS = MONDAY_MS + DAY_MS;

/** The check with a binding that records each mail, or refuses it while `fails()` says so. */
function checker(database: D1Database = db, fails = () => false) {
  const sent: Sent[] = [];
  const log: Record<string, unknown>[] = [];
  const send: SendEmail["send"] = async (message) => {
    if (fails()) throw Object.assign(new Error("refused"), { code: "E_INTERNAL_SERVER_ERROR" });
    sent.push(message);
  };
  const deps: MailDeps = { gate: d1AlertGate(database), mailer: { send }, to: "alert-recipient@example.com", log: (entry) => log.push(entry) };
  const run = (input: Partial<CheckInput> = {}) => runHealthCheck(deps, { db: database, secrets: ["PEPPER", "INVITE"], version: "v1", origin: "hourly", now: TUESDAY_MS, ...input });
  const kinds = () => sent.map((message) => [...message.text.matchAll(/^(?:ALERT|WARNING|NOTICE) ([a-z0-9_]+)$/gm)].map((match) => match[1]));
  return { deps, sent, log, run, kinds };
}

/** 00:00 UTC of Monday 16 November 2026, 01:00 in Berlin. */
const MONDAY_UTC = Math.floor(MONDAY_MS / DAY_MS) * DAY_MS;
const utc = (hours: number, minutes: number) => MONDAY_UTC + hours * HOUR_MS + minutes * 60_000;

const refusing: D1Database = {
  prepare: () => {
    throw new Error("D1_ERROR: daily limit exceeded");
  },
  batch: () => Promise.reject(new Error("D1_ERROR: daily limit exceeded")),
};

describe("the hourly check", () => {
  it("on a quiet connector mails once per version that the channel works, with the numbers, and then nothing", async () => {
    const { sent, log, run, kinds } = checker();
    await run();
    await run({ now: TUESDAY_MS + HOUR_MS });
    await run({ now: TUESDAY_MS + 3 * DAY_MS });
    expect(kinds()).toEqual([["ready"]]);
    expect(sent[0]!.subject).toBe("Connector: the alert channel works");
    expect(sent[0]!.text).toMatch(/^Numbers: 0 links \(new links stop at 3000\), 0 made this UTC day \(cap 300\), D1 size 0\.\d MB/m);
    expect(log.filter((entry) => "health" in entry)).toEqual([]);
    await run({ version: "v2", now: TUESDAY_MS + 3 * DAY_MS });
    expect(kinds()).toEqual([["ready"], ["ready"]]);
  });

  it("mails a condition health.mjs reports once a UTC day while it holds", async () => {
    const { log, run, kinds } = checker();
    await db.prepare("UPDATE totals SET links_today = 300, link_day = ?").bind(Math.floor(TUESDAY_MS / DAY_MS)).run();
    for (let hour = 0; hour < 10; hour++) await run({ secrets: ["PEPPER"], version: null, now: TUESDAY_MS + hour * HOUR_MS });
    expect(kinds()).toEqual([["invite_unset", "links_today"]]);
    expect(log).toContainEqual({ health: ["invite_unset", "links_today"] });
    // The next UTC day the day's links start again at 0; the missing invite still holds and is mailed again.
    await run({ secrets: ["PEPPER"], version: null, now: TUESDAY_MS + DAY_MS });
    expect(kinds()).toEqual([["invite_unset", "links_today"], ["invite_unset"]]);
  });

  it("names in the weekly and the ready mail what holds now, though it was mailed earlier that UTC day", async () => {
    const weekly = checker();
    // A request mails the missing invite at 00:30; Monday's daily run at 03:17 still finds it.
    await deliver(weekly.deps, [{ name: "invite_unset" }], utc(0, 30), "request");
    await weekly.run({ origin: "daily", secrets: ["PEPPER"], version: null, now: utc(3, 17) });
    expect(weekly.sent.map((message) => message.subject)).toEqual(["Connector alert invite_unset", "Connector: weekly check, still holding alert invite_unset"]);
    expect(weekly.kinds()[1]).toEqual(["weekly"]);
    expect(weekly.sent[1]!.text).toMatch(/^Still holding, .*: alert invite_unset\.$/m);

    await db.prepare("DELETE FROM alert_mail").run();
    const ready = checker();
    await deliver(ready.deps, [{ name: "invite_unset" }], utc(0, 30), "request");
    await ready.run({ secrets: ["PEPPER"], version: "v2", now: utc(0, 47) });
    expect(ready.sent[1]!.subject).toBe("Connector: the alert channel works, still holding alert invite_unset");
    expect(ready.kinds()[1]).not.toContain("invite_unset");
  });

  it("finds a missing pepper, which no connector runs without", async () => {
    const { run, kinds } = checker();
    await run({ secrets: ["INVITE"], version: null });
    expect(kinds()).toEqual([["pepper_unset"]]);
  });

  it("sends the weekly mail once a week from the first run of Berlin's Monday, and makes up a failed send that day", async () => {
    let failing = 1;
    const { sent, log, run, kinds } = checker(db, () => failing-- > 0);
    // Both crons on Sunday to Tuesday, and on the next Sunday and Monday (UTC days; the days between have no Monday in Berlin).
    // Sunday 23:47 UTC is Monday 00:47 in Berlin: the first try, which fails.
    const runs = [-1, 0, 1, 6, 7].flatMap((day) => [
      ...Array.from({ length: 24 }, (_, hour) => ({ origin: "hourly" as const, now: utc(hour, 47) + day * DAY_MS })),
      { origin: "daily" as const, now: utc(3, 17) + day * DAY_MS },
    ]).sort((a, b) => a.now - b.now);
    const at: number[] = [];
    for (const { origin, now } of runs) {
      const before = sent.length;
      await run({ origin, version: null, now });
      if (sent.length > before) at.push(now);
    }
    expect(log).toContainEqual({ alert_mail: "not_sent", kinds: ["weekly"], code: "E_INTERNAL_SERVER_ERROR" });
    // Tried again by the next hourly run; then held until the next Monday's first run after 00:00 UTC.
    expect(at).toEqual([utc(0, 47), utc(0, 47) + 7 * DAY_MS]);
    expect(kinds()).toEqual([["weekly"], ["weekly"]]);
  });

  it("while D1 refuses, mails each hourly run (24 a day) and not the daily one", async () => {
    const { sent, log, run, kinds } = checker(refusing);
    for (let hour = 0; hour < 24; hour++) await run({ secrets: ["PEPPER"], now: MONDAY_MS + hour * HOUR_MS });
    await run({ origin: "daily", secrets: ["PEPPER"] });
    expect(sent).toHaveLength(24);
    expect(kinds()[0]).toEqual(["d1_unavailable", "invite_unset"]);
    expect(sent[0]!.text).not.toContain("Numbers:");
    expect(log).toContainEqual({ health: ["d1_unavailable", "invite_unset"] });
  });
});
