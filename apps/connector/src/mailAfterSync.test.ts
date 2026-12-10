/**
 * An alert a sync relay request notes while it answers (the open pool used up) is mailed after its answer, through `waitUntil`,
 * as a connector request's is: not left in the outbox until some later request of the isolate happens to flush it.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { newToken, openWork } from "@studium-autopilot/relay/testing";
import type { WorkTerms } from "@studium-autopilot/connector/client";
import type { SendEmail } from "./alertMail";
import { createWorker, type Env, type Sources } from "./app";
import type { D1Database } from "./d1Store";
import { base64url, INVITE, PEPPER, testDatabase } from "./testing";
import { relayStorage, RELAY_ORIGIN } from "./testingRelay";

const NO_SOURCES = { central: { load: async () => ({ kind: "unavailable" }) }, mensa: { plan: async () => ({ kind: "unavailable" }) } } as unknown as Sources;
const worker = createWorker(() => NO_SOURCES);

let db: D1Database;
let disposeDb: () => Promise<void>;
let relay: Awaited<ReturnType<typeof relayStorage>>;
beforeAll(async () => {
  ({ db, dispose: disposeDb } = await testDatabase());
  relay = await relayStorage();
});
afterAll(async () => {
  await disposeDb();
  await relay.mf.dispose();
});

describe("a sync relay request's alert", () => {
  it("is mailed after its answer", async () => {
    const sent: unknown[] = [];
    const mail: SendEmail = { send: async (message) => void sent.push(message) };
    const env = { DB: db, RELAY: relay.db, SYNC: relay.r2, PEPPER: base64url(PEPPER), INVITE, SYNC_RELAY: "on", SYNC_OPEN: "12x4", ALERT_MAIL: mail, ALERT_TO: "alert-recipient@example.com" } as Env;
    const work: Promise<unknown>[] = [];
    const context = { waitUntil: (promise: Promise<unknown>) => void work.push(promise) };
    const post = (path: string, body: unknown) =>
      worker.fetch(new Request(`${RELAY_ORIGIN}${path}`, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": "198.19.9.9" }, body: JSON.stringify(body) }), env, context);
    const asked = (await (await post("/v1/sync/challenge", { kind: "open" })).json()) as { challenge: string; work: WorkTerms };
    // The open pool's standing spaces at their cap: the creation is refused and notes `relay_open_pool_used`.
    await relay.db.prepare("UPDATE relay_totals SET open_spaces = 200 WHERE id = 1").run();
    const token = newToken();
    const answer = await post("/v1/sync/space", { challenge: asked.challenge, token, proof: { kind: "open", work: await openWork(asked.challenge, token, asked.work) } });
    expect(answer.status).toBe(503);
    while (work.length > 0) await Promise.allSettled(work.splice(0));
    expect(sent).toHaveLength(1);
    await relay.db.prepare("UPDATE relay_totals SET open_spaces = 0 WHERE id = 1").run();
  });
});
