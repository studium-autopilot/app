/** Core App Attest gate on POST /v1/link: off refusal, valid attested link, replay refusal (incl. after delete & races), wrong secret/app/expired refusal before D1. */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { AppAttestConfig } from "@studium-autopilot/connector";
import { linkClientData } from "@studium-autopilot/connector/client";
import { attestation, authority } from "../../../packages/connector/src/attest/testing";
import { d1Store, type D1Database } from "./d1Store";
import { base64url, INVITE, json, MONDAY_MS, request, testDatabase, testServer, type TestServer } from "./testing";
import { metered } from "./testingAttacks";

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
  target.connector.fetch(
    request({
      method: "POST",
      path,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      address: `198.19.${++sent >> 8}.${sent & 255}`,
    }),
  );
const challengeOf = async (target = server) => {
  const res = await post(target, "/v1/link/challenge", {});
  expect(res.status).toBe(200);
  return json(res).challenge as string;
};
const sha256 = async (text: string) =>
  new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

async function attestedBody(challenge: string, opts: { attestedSecret?: string; appId?: string } = {}) {
  const secret = randomBytes(32).toString("base64url");
  const made = await attestation(ca, {
    appId: opts.appId ?? APP,
    clientDataHash: await sha256(linkClientData(challenge, opts.attestedSecret ?? secret)),
    now: MONDAY_MS,
  });
  return {
    key: base64url(randomBytes(32)),
    upload_secret: secret,
    attestation: {
      challenge,
      key_id: Buffer.from(made.keyId).toString("base64"),
      object: Buffer.from(made.object).toString("base64"),
    },
  };
}

describe("App Attest link gate", () => {
  it("refuses while off, creates one link per challenge (even under races/after delete), and leaves invite working", async () => {
    const off = testServer(db, undefined, { store: d1Store(meter.db) });
    expect([
      (await post(off, "/v1/link/challenge", {})).status,
      json(await post(off, "/v1/link/challenge", {})).error,
    ]).toEqual([403, "app_attest_off"]);

    const challenge = await challengeOf();
    const body = await attestedBody(challenge);
    const racing = await Promise.all(Array.from({ length: 5 }, () => post(server, "/v1/link", body)));
    expect(racing.map((r) => r.status).sort()).toEqual([201, 409, 409, 409, 409]);
    const made = racing.find((r) => r.status === 201)!;
    expect(json(made).link_id).toBe(challenge.split(".")[0]);
    expect(
      (
        await server.connector.fetch(
          request({
            method: "DELETE",
            path: "/v1/link",
            headers: { authorization: `Bearer ${json(made).link_id as string}.${body.upload_secret}` },
          }),
        )
      ).status,
    ).toBe(204);
    expect((await post(server, "/v1/link", body)).status).toBe(409);

    expect(
      (
        await post(server, "/v1/link", {
          key: base64url(randomBytes(32)),
          upload_secret: randomBytes(32).toString("base64url"),
          invite: INVITE,
        })
      ).status,
    ).toBe(201);
  });

  it("refuses wrong upload secret, wrong app, expired or foreign challenge before touching D1", async () => {
    for (const body of [
      await attestedBody(await challengeOf(), { attestedSecret: randomBytes(32).toString("base64url") }),
      await attestedBody(await challengeOf(), { appId: "ABCDE12345.com.example.other" }),
    ]) {
      const before = { ...meter.totals };
      expect([(await post(server, "/v1/link", body)).status, meter.totals]).toEqual([403, before]);
    }
    const elsewhere = testServer(db, undefined, {
      store: d1Store(meter.db),
      appAttest: config,
      pepper: new Uint8Array(32).fill(9),
    });
    expect((await post(server, "/v1/link", await attestedBody(await challengeOf(elsewhere)))).status).toBe(403);
    const stale = await attestedBody(await challengeOf());
    server.advance(5 * 60_000 + 1);
    expect((await post(server, "/v1/link", stale)).status).toBe(403);
  });
});
