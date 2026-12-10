/**
 * App Attest on `POST /v1/link` (phase 4): a genuine install links without the invite. The attestation is checked before D1 is
 * asked anything; the challenge is stateless and names the link's id, so one attestation makes one link; the upload secret is in
 * the attested client data, so an attestation can't be moved to another credential (docs/connector.md › App Attest).
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { AppAttestConfig } from "@studium-autopilot/connector";
import { linkClientData } from "@studium-autopilot/connector/client";
import { attestation, authority } from "../../../packages/connector/src/attest/testing";
import { d1Store, type D1Database } from "./d1Store";
import { metered } from "./testingAttacks";
import { base64url, INVITE, json, MONDAY_MS, request, testDatabase, testServer, type TestServer } from "./testing";

const APP = "ABCDE12345.io.github.pdotwalt.studiumautopilot";
const ca = await authority(MONDAY_MS);
const config: AppAttestConfig = { appId: APP, development: false, root: ca.root };

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

let meter: ReturnType<typeof metered>;
let server: TestServer;
beforeEach(() => {
  meter = metered(db);
  server = testServer(db, undefined, { store: d1Store(meter.db), appAttest: config });
});

let sent = 0;
const post = (target: TestServer, path: string, body: unknown) =>
  target.connector.fetch(request({ method: "POST", path, headers: { "content-type": "application/json" }, body: JSON.stringify(body), address: `198.19.${++sent >> 8}.${sent & 255}` }));

const challengeOf = async (target = server) => {
  const answer = await post(target, "/v1/link/challenge", {});
  expect(answer.status).toBe(200);
  return json(answer).challenge as string;
};

const standard = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64");
const sha256 = async (text: string) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

/** What the app sends: K, U and an attestation over the challenge and U. */
async function attestedBody(challenge: string, options: { secret?: string; attestedSecret?: string; appId?: string } = {}) {
  const secret = options.secret ?? randomBytes(32).toString("base64url");
  const made = await attestation(ca, { appId: options.appId ?? APP, clientDataHash: await sha256(linkClientData(challenge, options.attestedSecret ?? secret)), now: MONDAY_MS });
  return { key: base64url(randomBytes(32)), upload_secret: secret, attestation: { challenge, key_id: standard(made.keyId), object: standard(made.object) } };
}

describe("the challenge", () => {
  it("is refused while App Attest is off, and the app is told so", async () => {
    const off = testServer(db, undefined, { store: d1Store(meter.db) });
    const answer = await post(off, "/v1/link/challenge", {});
    expect([answer.status, json(answer).error]).toEqual([403, "app_attest_off"]);
    const link = await post(off, "/v1/link", await attestedBody(await challengeOf()));
    expect([link.status, json(link).error]).toEqual([403, "app_attest_off"]);
  });

  it("reads and writes nothing, and is not kept", async () => {
    const before = { ...meter.totals };
    const answer = await post(server, "/v1/link/challenge", {});
    expect(meter.totals).toEqual(before);
    expect(answer.headers["cache-control"]).toBe("no-store");
    expect(json(answer).expires_at).toBe(MONDAY_MS + 5 * 60_000);
  });
});

describe("an attested link", () => {
  it("needs no invite and gets the challenge's id", async () => {
    const challenge = await challengeOf();
    const answer = await post(server, "/v1/link", await attestedBody(challenge));
    expect(answer.status).toBe(201);
    expect(json(answer).link_id).toBe(challenge.split(".")[0]);
  });

  it("can't be made twice from one attestation, also after the link was deleted, nor with another challenge", async () => {
    const body = await attestedBody(await challengeOf());
    const made = await post(server, "/v1/link", body);
    expect(made.status).toBe(201);
    const again = await post(server, "/v1/link", body);
    expect([again.status, json(again).error]).toEqual([409, "challenge_used"]);
    const authorization = `Bearer ${json(made).link_id as string}.${body.upload_secret}`;
    expect((await server.connector.fetch(request({ method: "DELETE", path: "/v1/link", headers: { authorization } }))).status).toBe(204);
    const deleted = await post(server, "/v1/link", body);
    expect([deleted.status, json(deleted).error]).toEqual([409, "challenge_used"]);
    const other = await post(server, "/v1/link", { ...body, attestation: { ...body.attestation, challenge: await challengeOf() } });
    expect([other.status, json(other).error]).toEqual([403, "device_not_verified"]);
    // Its mark lasts as long as the challenge: another link 1 ms before it runs out, which clears the marks run out, leaves it.
    server.advance(5 * 60_000 - 1);
    expect((await post(server, "/v1/link", await attestedBody(await challengeOf()))).status).toBe(201);
    const late = await post(server, "/v1/link", body);
    expect([late.status, json(late).error]).toEqual([409, "challenge_used"]);
  });

  it.each([5, 10, 20])("of one body sent %i times at once is made and counted once, the rest refused as used: no D1 error, no alert", async (times) => {
    const alerts: unknown[] = [];
    const errors: string[] = [];
    const watchedDb: D1Database = { prepare: (sql) => db.prepare(sql), batch: (statements) => db.batch(statements).catch((error: unknown) => (errors.push(String(error)), Promise.reject(error))) };
    const racing = testServer(db, undefined, { store: d1Store(watchedDb), appAttest: config, alert: (line) => alerts.push(line) });
    const counts = () => db.prepare("SELECT links, links_today, open_links_today, (SELECT COUNT(*) FROM links) AS rows FROM totals").first<{ links: number; links_today: number; open_links_today: number; rows: number }>();
    const before = (await counts())!;
    const body = await attestedBody(await challengeOf(racing));
    const answers = await Promise.all(Array.from({ length: times }, () => post(racing, "/v1/link", body)));
    expect(answers.map((answer) => [answer.status, json(answer).error ?? null]).sort()).toEqual([[201, null], ...Array.from({ length: times - 1 }, () => [409, "challenge_used"])]);
    expect([alerts, errors]).toEqual([[], []]);
    // The losers' batches commit (their inserts do nothing), so none of them may count the winner's link again.
    expect(await counts()).toEqual({ links: before.links + 1, links_today: before.links_today + 1, open_links_today: before.open_links_today, rows: before.rows + 1 });
    expect((await post(racing, "/v1/link", await attestedBody(await challengeOf(racing)))).status).toBe(201);
    expect(await counts()).toEqual({ links: before.links + 2, links_today: before.links_today + 2, open_links_today: before.open_links_today, rows: before.rows + 2 });
  });

  it("is refused for another upload secret than the attested one, another app or an old challenge, before D1 is asked", async () => {
    const alerts: unknown[] = [];
    const watched = testServer(db, undefined, { store: d1Store(meter.db), appAttest: config, alert: (line) => alerts.push(line) });
    const cases = [
      await attestedBody(await challengeOf(), { attestedSecret: randomBytes(32).toString("base64url") }),
      await attestedBody(await challengeOf(), { appId: "ABCDE12345.com.example.other" }),
    ];
    for (const body of cases) {
      const before = { ...meter.totals };
      const refused = await post(watched, "/v1/link", body);
      expect([refused.status, json(refused).error]).toEqual([403, "device_not_verified"]);
      expect(meter.totals).toEqual(before);
    }
    expect(alerts).toEqual([
      { alert: "attest_refused", reason: "nonce" },
      { alert: "attest_refused", reason: "app" },
    ]);
    const stale = await attestedBody(await challengeOf());
    server.advance(5 * 60_000 + 1);
    const late = await post(server, "/v1/link", stale);
    expect([late.status, json(late).error]).toEqual([403, "challenge_expired"]);
  });

  it("refuses a challenge this server didn't issue and malformed parts", async () => {
    const elsewhere = testServer(db, undefined, { store: d1Store(meter.db), appAttest: config, pepper: new Uint8Array(32).fill(9) });
    const forged = await post(server, "/v1/link", await attestedBody(await challengeOf(elsewhere)));
    expect([forged.status, json(forged).error]).toEqual([403, "challenge_expired"]);
    const body = await attestedBody(await challengeOf());
    for (const attestationField of [null, "x", [], { ...body.attestation, key_id: "not base64!" }, { ...body.attestation, object: "QQ" }]) {
      const refused = await post(server, "/v1/link", { ...body, attestation: attestationField });
      expect(refused.status, JSON.stringify(attestationField)).toBeGreaterThanOrEqual(400);
      expect(refused.status).toBeLessThan(500);
    }
  });

  it("leaves the invite working for whoever has it", async () => {
    const answer = await post(server, "/v1/link", { key: base64url(randomBytes(32)), upload_secret: randomBytes(32).toString("base64url"), invite: INVITE });
    expect(answer.status).toBe(201);
  });
});
