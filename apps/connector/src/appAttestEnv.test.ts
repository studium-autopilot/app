/**
 * `APP_ATTEST_APP_ID` as the production Worker (`worker.ts`) reads it: set to `<team id>.<bundle id>`, App Attest is on; unset,
 * it is off quietly; set but malformed (a lowercase team id, a space or line break from the dashboard), it is off and says so in
 * Workers Logs and the alert mail (`app_attest_invalid`), so Philip doesn't turn it on and leave every student unable to link.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { SendEmail } from "./alertMail";
import type { Env } from "./app";
import type { D1Database } from "./d1Store";
import { testDatabase } from "./testing";
import production from "./worker";

const PEPPER = "ZGV2LW9ubHktcGVwcGVyLW5vdC1hLXNlY3JldC0wMDE";
const INVITE = "ZGV2LW9ubHktaW52aXRlLW5vdC1hLXNlY3JldC0wMDE";
const APP = "ABCDE12345.io.github.pdotwalt.studiumautopilot";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());
beforeEach(async () => void (await db.prepare("DELETE FROM alert_mail").run()));

/** A fresh environment with the variable as given: the challenge's answer, the alert lines logged and the kinds mailed. */
async function challengeWith(appId: string | undefined) {
  const subjects: string[] = [];
  const mail: SendEmail = { send: async (message) => void subjects.push(message.subject) };
  const env: Env = { DB: db, PEPPER, INVITE, ALERT_MAIL: mail, ALERT_TO: "alert-recipient@example.com", ...(appId === undefined ? {} : { APP_ATTEST_APP_ID: appId }) };
  const work: Promise<unknown>[] = [];
  const lines: unknown[] = [];
  const spy = vi.spyOn(console, "log").mockImplementation((line: unknown) => {
    try {
      lines.push(JSON.parse(String(line)));
    } catch {
      lines.push(line);
    }
  });
  try {
    const request = () => new Request("http://localhost:8787/v1/link/challenge", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    const answers = [await production.fetch(request(), env, { waitUntil: (promise) => void work.push(promise) }), await production.fetch(request(), env, { waitUntil: (promise) => void work.push(promise) })];
    await Promise.allSettled(work);
    const bodies = await Promise.all(answers.map(async (answer) => [answer.status, ((await answer.json()) as { error?: string }).error ?? null]));
    return { bodies, alerts: lines.filter((line) => typeof line === "object" && line !== null && "alert" in line), subjects };
  } finally {
    spy.mockRestore();
  }
}

describe("APP_ATTEST_APP_ID", () => {
  it("turns App Attest on when it names a team id and a bundle id", async () => {
    const { bodies, alerts, subjects } = await challengeWith(APP);
    expect(bodies).toEqual([
      [200, null],
      [200, null],
    ]);
    expect(alerts).toEqual([]);
    expect(subjects).toEqual([]);
  });

  it("leaves it off without a word while unset or empty", async () => {
    for (const appId of [undefined, ""]) {
      const { bodies, alerts, subjects } = await challengeWith(appId);
      expect(bodies).toEqual([
        [403, "app_attest_off"],
        [403, "app_attest_off"],
      ]);
      expect(alerts).toEqual([]);
      expect(subjects).toEqual([]);
    }
  });

  it("leaves it off and says so, once per isolate, when it is set but malformed", async () => {
    for (const appId of ["abcde12345.io.github.pdotwalt.studiumautopilot", `${APP} `, `${APP}\n`, ` ${APP}`, "ABCDE12345", "io.github.pdotwalt.studiumautopilot"]) {
      await db.prepare("DELETE FROM alert_mail").run();
      const { bodies, alerts, subjects } = await challengeWith(appId);
      expect(bodies).toEqual([
        [403, "app_attest_off"],
        [403, "app_attest_off"],
      ]);
      expect(alerts).toEqual([{ alert: "app_attest_invalid" }]);
      expect(subjects).toEqual(["Connector alert app_attest_invalid"]);
    }
  });
});
