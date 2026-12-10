/**
 * The alert mail in the production Worker (`worker.ts`): a request's alert is mailed after its answer, through `waitUntil`; a
 * mail that fails changes no answer, the consent flow's error page included; a flood of failing requests while D1 refuses mails
 * nothing, the hourly check then once; the crons check even without a pepper. And `wrangler.toml` holds no recipient: the only
 * addresses in it are the sender on the connector's own domain and dev's invented one.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import wranglerToml from "../wrangler.toml?raw";
import { SENDER, type SendEmail } from "./alertMail";
import type { Env } from "./app";
import type { D1Database } from "./d1Store";
import { MONDAY_MS, testDatabase } from "./testing";
import production from "./worker";

const PEPPER = "ZGV2LW9ubHktcGVwcGVyLW5vdC1hLXNlY3JldC0wMDE";
const INVITE = "ZGV2LW9ubHktaW52aXRlLW5vdC1hLXNlY3JldC0wMDE";
const TO = "alert-recipient@example.com";
type Sent = Parameters<SendEmail["send"]>[0];

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(async () => void (await db.prepare("DELETE FROM alert_mail").run()));

const refusing: D1Database = {
  prepare: () => {
    throw new Error("D1_ERROR: daily limit exceeded");
  },
  batch: () => Promise.reject(new Error("D1_ERROR: daily limit exceeded")),
};
/** A D1 that refuses the connector's queries but not the mail's gate: so a failing request's mail reaches the binding. */
const refusingButTheGate: D1Database = { prepare: (sql) => (sql.includes("alert_mail") ? db.prepare(sql) : refusing.prepare(sql)), batch: refusing.batch };

/** A fresh environment (the Worker keeps its connector and outbox per environment), its mail and its `waitUntil` work. */
function world(overrides: Partial<Env> = {}, fails = false) {
  const sent: Sent[] = [];
  const binding: SendEmail = {
    send: async (message) => {
      if (fails) throw Object.assign(new Error("refused"), { code: "E_DELIVERY_FAILED" });
      sent.push(message);
    },
  };
  const env: Env = { DB: db, PEPPER, INVITE, ALERT_MAIL: binding, ALERT_TO: TO, CF_VERSION_METADATA: { id: "0f1e2d3c-0000-4000-8000-000000000000" }, ...overrides };
  const work: Promise<unknown>[] = [];
  const context = { waitUntil: (promise: Promise<unknown>) => void work.push(promise) };
  const settled = async () => {
    // The janitor's own promise rejects while D1 refuses, as on Cloudflare; the mail's never does.
    while (work.length > 0) await Promise.allSettled(work.splice(0));
  };
  const kinds = () => sent.flatMap((message) => [...message.text.matchAll(/^(?:ALERT|WARNING|NOTICE) ([a-z0-9_]+)$/gm)].map((match) => match[1]));
  return { env, sent, context, settled, kinds };
}

const link = (invite?: string) =>
  new Request("http://localhost:8787/v1/link", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...(invite ? { invite } : {}), key: "A".repeat(43), upload_secret: "Q".repeat(43) }),
  });
const token = () => new Request("http://localhost:8787/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "grant_type=authorization_code&code=nope&client_id=c_x" });
const authorize = () => new Request("http://localhost:8787/authorize?response_type=code&client_id=c_0123456789abcdefABCDEF&redirect_uri=http%3A%2F%2F127.0.0.1%2Fcb&state=s&code_challenge=" + "c".repeat(43) + "&code_challenge_method=S256");

describe("the Worker's alert mail", () => {
  it("mails a request's alert after its answer", async () => {
    const { env, sent, context, settled, kinds } = world({ INVITE: undefined });
    const answer = await production.fetch(link(INVITE), env, context);
    expect(answer.status).toBe(403);
    await settled();
    expect(kinds()).toEqual(["invite_unset"]);
    expect(sent[0]).toMatchObject({ to: TO, from: SENDER });
  });

  it("answers as without mail when the mail fails, on the consent page too", async () => {
    const cases = [
      { request: () => link(INVITE), env: { INVITE: undefined }, status: 403 },
      { request: authorize, env: { DB: refusingButTheGate }, status: 400 }, // the error page, as every one
      { request: () => link(INVITE), env: { DB: refusingButTheGate }, status: 503 },
    ];
    for (const { request, env, status } of cases) {
      await db.prepare("DELETE FROM alert_mail").run();
      const quiet = world({ ...env, ALERT_MAIL: undefined });
      const failing = world(env, true);
      const without = await production.fetch(request(), quiet.env, quiet.context);
      const withFailing = await production.fetch(request(), failing.env, failing.context);
      expect([withFailing.status, without.status]).toEqual([status, status]);
      expect(await withFailing.text()).toBe(await without.text());
      await failing.settled();
      expect(failing.sent).toHaveLength(0);
    }
  });

  it("a flood of failing requests while D1 refuses mails nothing; the hourly check then mails once", async () => {
    const { env, sent, context, settled, kinds } = world({ DB: refusing });
    const answers = await Promise.all(Array.from({ length: 200 }, () => production.fetch(token(), env, context)));
    expect(answers.every((answer) => answer.status === 503)).toBe(true);
    await settled();
    expect(sent).toHaveLength(0);
    await production.scheduled({ cron: "47 * * * *" }, env, context);
    await settled();
    expect(kinds()).toEqual(["d1_unavailable"]);
  });

  it("the crons check without a pepper too, say the channel works once per version, and on Berlin's Monday send the weekly mail", async () => {
    // The Worker reads the system clock: a Tuesday first, whose runs don't offer the weekly mail.
    vi.useFakeTimers({ toFake: ["Date"], now: MONDAY_MS + 86_400_000 });
    try {
      const unconfigured = world({ PEPPER: undefined });
      expect((await production.fetch(token(), unconfigured.env, unconfigured.context)).status).toBe(503);
      await unconfigured.settled();
      expect(unconfigured.kinds()).toEqual(["pepper_unset"]);
      await production.scheduled({ cron: "47 * * * *" }, unconfigured.env, unconfigured.context);
      await unconfigured.settled();
      expect(unconfigured.kinds()).toEqual(["pepper_unset", "ready"]);

      const quiet = world({ CF_VERSION_METADATA: { id: "1a2b3c4d-0000-4000-8000-000000000000" } });
      await production.scheduled({ cron: "47 * * * *" }, quiet.env, quiet.context);
      await production.scheduled({ cron: "47 * * * *" }, quiet.env, quiet.context);
      await quiet.settled();
      expect(quiet.kinds()).toEqual(["ready"]);
      // Monday: the hourly cron sends it as the daily one would, once.
      vi.setSystemTime(MONDAY_MS + 7 * 86_400_000);
      await production.scheduled({ cron: "47 * * * *" }, quiet.env, quiet.context);
      await production.scheduled({ cron: "17 3 * * *" }, quiet.env, quiet.context);
      await quiet.settled();
      expect(quiet.kinds()).toEqual(["ready", "weekly"]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("wrangler.toml's mail", () => {
  it("binds Email Routing with the connector's sender only, and holds no recipient", () => {
    const bindings = wranglerToml.split(/^\[\[(?:env\.dev\.)?send_email\]\]$/m).slice(1).map((rest) => rest.split(/^\[/m)[0] ?? "");
    expect(bindings).toHaveLength(2);
    for (const binding of bindings) {
      expect(binding).toMatch(/^name = "ALERT_MAIL"$/m);
      expect(binding).toContain(`allowed_sender_addresses = ["${SENDER.email}"]`);
      expect(binding).not.toMatch(/destination/);
    }
    const addresses = [...wranglerToml.matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)].map((match) => match[0]);
    expect(new Set(addresses)).toEqual(new Set([SENDER.email, "connector-alerts-dev@example.com"]));
    expect(wranglerToml.split(/^\[/m)[0]).not.toMatch(/ALERT_TO/);
  });
});
