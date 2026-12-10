/**
 * The alert mail's gate and delivery on Miniflare's D1 (docs/connector.md › Deploying › Alerts): one mail per kind and UTC day
 * however many requests and isolates hit the alert at once; nothing from a request while D1 refuses, and one mail per hourly
 * run then; a send that fails, throws or hangs changes nothing but the log, and is tried again an hour later; without the
 * binding or the recipient nothing is claimed. The log names kinds and Cloudflare's codes, never the recipient.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { d1AlertGate, LEASE_MS, nextUtcDay, type AlertGate } from "./alertGate";
import { alertOutbox, deliver, recipientOf, SENDER, type MailDeps, type SendEmail } from "./alertMail";
import type { D1Database } from "./d1Store";
import type { Finding } from "./healthRules";
import { MONDAY_MS, testDatabase } from "./testing";
import { metered } from "./testingAttacks";

const TO = "alert-recipient@example.com";
type Sent = Parameters<SendEmail["send"]>[0];

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(async () => void (await db.prepare("DELETE FROM alert_mail").run()));

/** A binding that records what it sends, or fails the way it's told to. */
function mailer(fails: "no" | "rejects" | "throws" | "hangs" = "no") {
  const sent: Sent[] = [];
  const binding: SendEmail = {
    send(message) {
      if (fails === "throws") throw Object.assign(new Error(`refused for ${message.to}`), { code: "E_RECIPIENT_NOT_ALLOWED" });
      if (fails === "rejects") return Promise.reject(new Error(`delivery to ${message.to} failed`));
      if (fails === "hangs") return new Promise(() => undefined);
      sent.push(message);
      return Promise.resolve({ messageId: "test" });
    },
  };
  return { sent, binding };
}

function deps(binding: SendEmail | null, database: D1Database = db, to: string | null = TO) {
  const log: Record<string, unknown>[] = [];
  const mail: MailDeps = { gate: d1AlertGate(database), mailer: binding, to, log: (entry) => log.push(entry), timeoutMs: 50 };
  return { mail, log };
}

/** A D1 whose every query fails, as past its day's limits. */
const refusing: D1Database = {
  prepare: () => {
    throw new Error("D1_ERROR: daily limit exceeded");
  },
  batch: () => Promise.reject(new Error("D1_ERROR: daily limit exceeded")),
};

/** One kind through the gate's claim of many. */
const claim = async (gate: AlertGate, kind: string, now: number) => (await gate.claim([kind], now)).has(kind);

const kindsOf = (sent: Sent[]) => sent.flatMap((message) => [...message.text.matchAll(/^(?:ALERT|WARNING|NOTICE) ([a-z0-9_]+)$/gm)].map((match) => match[1]));

describe("the gate", () => {
  it("lets one of 50 claims at once through, holds the kind an hour, and after a mail until 00:00 UTC", async () => {
    const gate = d1AlertGate(db);
    const claims = await Promise.all(Array.from({ length: 50 }, () => claim(gate, "failed", MONDAY_MS)));
    expect(claims.filter(Boolean)).toHaveLength(1);
    expect(await claim(gate, "failed", MONDAY_MS + LEASE_MS - 1)).toBe(false);
    expect(await claim(gate, "failed", MONDAY_MS + LEASE_MS)).toBe(true);
    await gate.sent([{ kind: "failed", until: nextUtcDay(MONDAY_MS) }]);
    expect(await claim(gate, "failed", nextUtcDay(MONDAY_MS) - 1)).toBe(false);
    expect(await claim(gate, "failed", nextUtcDay(MONDAY_MS))).toBe(true);
    // Another kind is a row of its own.
    expect(await claim(gate, "links_today", MONDAY_MS)).toBe(true);
  });

  it("writes 1 row for a claim, 0 for one that loses, 1 for a mail recorded (Miniflare's count, as Limits' tables use)", async () => {
    const meter = metered(db);
    const gate = d1AlertGate(meter.db);
    const written = async (step: () => Promise<unknown>) => {
      const before = meter.totals.written;
      await step();
      return meter.totals.written - before;
    };
    expect(await written(() => claim(gate, "size_unknown", MONDAY_MS))).toBe(1);
    expect(await written(() => claim(gate, "size_unknown", MONDAY_MS + 1))).toBe(0);
    expect(await written(() => gate.sent([{ kind: "size_unknown", until: nextUtcDay(MONDAY_MS) }]))).toBe(1);
    expect(await written(() => claim(gate, "size_unknown", nextUtcDay(MONDAY_MS)))).toBe(1);
  });

  it("never sets a kind back: a late claim stamped before an earlier mail's hold can't take it", async () => {
    const gate = d1AlertGate(db);
    expect(await claim(gate, "links_today", MONDAY_MS)).toBe(true);
    await gate.sent([{ kind: "links_today", until: nextUtcDay(MONDAY_MS) }]);
    await gate.sent([{ kind: "links_today", until: MONDAY_MS }]);
    expect(await claim(gate, "links_today", MONDAY_MS + 2 * LEASE_MS)).toBe(false);
  });

  it("claims and records a mail of many kinds in two D1 queries, each kind held as if alone", async () => {
    // A cron's run shares Workers Free's 50 D1 queries with both janitors: two queries a kind would pass them.
    let queries = 0;
    const counting: D1Database = { prepare: (sql) => (queries++, db.prepare(sql)), batch: (statements) => (queries += statements.length, db.batch(statements)) };
    expect(await claim(d1AlertGate(db), "links_today", MONDAY_MS)).toBe(true);
    const { sent, binding } = mailer();
    const findings: Finding[] = [{ name: "links_today", links: 300 }, { name: "invite_unset" }, { name: "relay_budget_half" }, { name: "relay_creations_day" }, { name: "relay_new_paused" }, { name: "free_half" }, { name: "links_count_drift" }, { name: "ready", version: "v1" }, { name: "weekly" }, { name: "connector_full", links: 3_000 }, { name: "attest_status_stale", days: 3, off_after_days: 14 }, { name: "attest_roots_changed" }, { name: "android_key_invalid" }];
    await deliver(deps(binding, counting).mail, findings, MONDAY_MS + 1, "daily");
    expect(queries).toBe(2);
    // The kind claimed before is held for its hour (the mail names it as still holding); the rest went out in one mail.
    expect(sent).toHaveLength(1);
    expect(kindsOf(sent).sort()).toEqual(findings.map((finding) => finding.name).filter((name) => name !== "links_today").sort());
    expect(sent[0]!.text).toContain("Still holding");
    const gate = d1AlertGate(db);
    expect(await claim(gate, "invite_unset", nextUtcDay(MONDAY_MS) - 1)).toBe(false);
    expect(await claim(gate, "invite_unset", nextUtcDay(MONDAY_MS))).toBe(true);
    expect(await claim(gate, "weekly", nextUtcDay(MONDAY_MS))).toBe(false);
    expect(await claim(gate, "ready:v1", MONDAY_MS + 365 * 86_400_000)).toBe(false);
    expect(await claim(gate, "links_today", MONDAY_MS + LEASE_MS)).toBe(true);
  });
});

describe("a request's alerts", () => {
  it("a flood of the same alerts in five isolates at once is one mail per kind", async () => {
    const { sent, binding } = mailer();
    const isolates = Array.from({ length: 5 }, () => alertOutbox(deps(binding).mail));
    for (const outbox of isolates) {
      for (let i = 0; i < 200; i++) {
        outbox.note({ name: "failed", endpoint: "/token" }, MONDAY_MS + i);
        outbox.note({ name: "links_today", links: 300 }, MONDAY_MS + i);
        outbox.note({ name: "connector_full", links: 3_000, bytes: 1 }, MONDAY_MS + i);
      }
    }
    await Promise.all(isolates.map((outbox) => outbox.flush(MONDAY_MS + 300)));
    expect(kindsOf(sent).sort()).toEqual(["connector_full", "failed", "links_today"]);
    expect(sent.every((message) => message.to === TO && message.from.email === SENDER.email)).toBe(true);
    // The rest of the UTC day nothing more, though the alerts keep coming; the next day again.
    for (const outbox of isolates) outbox.note({ name: "failed", endpoint: "/mcp" }, MONDAY_MS + 2 * LEASE_MS);
    await Promise.all(isolates.map((outbox) => outbox.flush(MONDAY_MS + 2 * LEASE_MS)));
    expect(kindsOf(sent)).toHaveLength(3);
    const tomorrow = nextUtcDay(MONDAY_MS) + 60_000;
    isolates[0]!.note({ name: "failed", endpoint: "/mcp" }, tomorrow);
    await isolates[0]!.flush(tomorrow);
    expect(kindsOf(sent).filter((kind) => kind === "failed")).toHaveLength(2);
  });

  it("each isolate asks the gate about a kind at most once an hour", async () => {
    let queries = 0;
    const counting: D1Database = { prepare: (sql) => (queries++, db.prepare(sql)), batch: (statements) => db.batch(statements) };
    const outbox = alertOutbox(deps(mailer().binding, counting).mail);
    for (let i = 0; i < 1_000; i++) {
      outbox.note({ name: "failed", endpoint: "/token" }, MONDAY_MS + i);
      await outbox.flush(MONDAY_MS + i);
    }
    expect(queries).toBe(2); // the claim, and the mail recorded
    outbox.note({ name: "failed", endpoint: "/token" }, MONDAY_MS + LEASE_MS);
    expect(outbox.pending()).toBe(true);
  });

  it("while D1 refuses, a request mails nothing", async () => {
    const { sent, binding } = mailer();
    const { mail, log } = deps(binding, refusing);
    const outboxes = Array.from({ length: 5 }, () => alertOutbox(mail));
    for (const outbox of outboxes) for (let i = 0; i < 100; i++) outbox.note({ name: "failed", endpoint: "/token" }, MONDAY_MS + i);
    await Promise.all(outboxes.map((outbox) => outbox.flush(MONDAY_MS + 100)));
    expect(sent).toHaveLength(0);
    expect(log).toContainEqual({ alert_mail: "gate_refused", kinds: ["failed"] });
  });

  it("noting never throws, whatever the finding", () => {
    const outbox = alertOutbox(deps(mailer().binding).mail);
    expect(() => outbox.note(null as never, MONDAY_MS)).not.toThrow();
  });
});

describe("delivery", () => {
  it("while D1 refuses, the hourly check mails once a run, the daily one not at all", async () => {
    const { sent, binding } = mailer();
    const { mail } = deps(binding, refusing);
    for (let hour = 0; hour < 24; hour++) await deliver(mail, [{ name: "d1_unavailable" }, { name: "ready", version: "v1" }], MONDAY_MS + hour * LEASE_MS, "hourly");
    await deliver(mail, [{ name: "d1_unavailable" }], MONDAY_MS, "daily");
    expect(sent).toHaveLength(24);
    expect(kindsOf(sent.slice(0, 1))).toEqual(["d1_unavailable"]);
    expect(sent[0]!.text).toContain("once a run while D1 refuses");
  });

  it("when D1 answers the check but refuses the gate, the hourly mail says so", async () => {
    const { sent, binding } = mailer();
    await deliver(deps(binding, refusing).mail, [{ name: "links_today", links: 300 }], MONDAY_MS, "hourly");
    expect(kindsOf(sent)).toEqual(["mail_gate_failed", "links_today"]);
  });

  it("a send that throws, rejects or hangs only logs its code, and is tried again an hour later", async () => {
    for (const fails of ["throws", "rejects", "hangs"] as const) {
      await db.prepare("DELETE FROM alert_mail").run();
      const { binding } = mailer(fails);
      const { mail, log } = deps(binding);
      await expect(deliver(mail, [{ name: "invite_unset" }], MONDAY_MS, "request")).resolves.toBeUndefined();
      const code = { throws: "E_RECIPIENT_NOT_ALLOWED", rejects: "error", hangs: "timeout" }[fails];
      expect(log).toEqual([{ alert_mail: "not_sent", kinds: ["invite_unset"], code }]);
      expect(JSON.stringify(log)).not.toContain(TO);
      const working = mailer();
      const again = { ...mail, mailer: working.binding };
      await deliver(again, [{ name: "invite_unset" }], MONDAY_MS + LEASE_MS - 1, "request");
      expect(working.sent).toHaveLength(0);
      await deliver(again, [{ name: "invite_unset" }], MONDAY_MS + LEASE_MS, "request");
      expect(working.sent).toHaveLength(1);
    }
  });

  it("without the binding or the recipient nothing is claimed, so the mail goes once both are there", async () => {
    for (const [binding, to] of [[null, TO], [mailer().binding, null]] as const) {
      const { mail, log } = deps(binding, db, to);
      await deliver(mail, [{ name: "ready", version: "v1" }], MONDAY_MS, "hourly");
      expect(log).toEqual([{ alert_mail: "unset", kinds: ["ready"] }]);
    }
    const { sent, binding } = mailer();
    await deliver(deps(binding).mail, [{ name: "ready", version: "v1" }], MONDAY_MS, "hourly");
    expect(kindsOf(sent)).toEqual(["ready"]);
  });

  it("ready goes once per version, weekly once in six days, the same kind twice in one run once", async () => {
    const { sent, binding } = mailer();
    const { mail } = deps(binding);
    await deliver(mail, [{ name: "ready", version: "v1" }, { name: "connector_full", links: 3_000 }, { name: "connector_full", bytes: 400_000_000 }], MONDAY_MS, "hourly");
    expect(kindsOf(sent)).toEqual(["connector_full", "ready"]);
    expect(sent[0]!.text).toContain("3000 links (cap 3000), D1 at 400.0 MB (cap 400.0 MB)");
    await deliver(mail, [{ name: "ready", version: "v1" }], MONDAY_MS + 30 * 86_400_000, "hourly");
    await deliver(mail, [{ name: "ready", version: "v2" }, { name: "weekly" }], MONDAY_MS + 2 * LEASE_MS, "daily");
    await deliver(mail, [{ name: "weekly" }], MONDAY_MS + 6 * 86_400_000, "daily");
    expect(kindsOf(sent.slice(1))).toEqual(["ready", "weekly"]);
    await deliver(mail, [{ name: "weekly" }], MONDAY_MS + 7 * 86_400_000, "daily");
    expect(kindsOf(sent.slice(2))).toEqual(["weekly"]);
  });
});

describe("the recipient", () => {
  it("is one address or unset", () => {
    expect(recipientOf(` ${TO}\n`)).toBe(TO);
    for (const value of [undefined, "", "no-at-sign", "a@b", "a@example.com, b@example.com", "Name <a@example.com>", "a@example.com\r\nBcc: b@example.com", `${"a".repeat(250)}@example.com`]) {
      expect(recipientOf(value)).toBeNull();
    }
  });
});
