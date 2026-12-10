/**
 * D1 rows written by approving a sign-in in the app (docs/connector.md › Approving in the app, › D1 rows written a day): reading
 * a request writes nothing, an answer and the browser finishing write no more than a code and its sign-in, and a repeated answer
 * writes nothing. An answer counts as one of the link's 20 pairing codes a Berlin day, so `credentialWrites.test.ts`'s day holds.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { HttpResponse } from "@studium-autopilot/connector";
import { d1Store, type D1Database } from "./d1Store";
import { metered } from "./testingAttacks";
import { linkDevice, testDatabase, testServer, type TestServer } from "./testing";
import { answerApproval, askApproval, openSignIn, tokenOf, waitPage } from "./testingApproval";

let raw: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db: raw, dispose } = await testDatabase()));
afterAll(() => dispose());

let meter: ReturnType<typeof metered>;
let server: TestServer;
beforeEach(() => {
  meter = metered(raw);
  server = testServer(raw, undefined, { store: d1Store(meter.db) });
});

/** Rows written while `send` runs. */
async function rowsWritten(send: () => Promise<HttpResponse>): Promise<{ rows: number; response: HttpResponse }> {
  const before = meter.totals.written;
  const response = await send();
  return { rows: meter.totals.written - before, response };
}

describe("approving a sign-in in the app", () => {
  it("writes no more than a code and its sign-in, and counts as one of the link's 20 codes a day, so the credential's day holds", async () => {
    const link = await linkDevice(server);
    const rows: Record<string, number> = {};
    const measure = async (name: string, send: () => Promise<HttpResponse>, status: number) => {
      const { rows: written, response } = await rowsWritten(send);
      expect(response.status, name).toBe(status);
      rows[name] = written;
    };
    const first = await openSignIn(server);
    const token = await tokenOf(server, first);
    await measure("POST /v1/link/approval", () => askApproval(server, link, token), 200);
    await measure("answer yes, the link's first", () => answerApproval(server, link, token, "yes"), 204);
    await measure("answer yes, again", () => answerApproval(server, link, token, "yes"), 409);
    await measure("the wait page, finishing", () => waitPage(server, first), 302);
    const second = await openSignIn(server);
    const next = await tokenOf(server, second);
    await measure("answer no, replacing the link's last", () => answerApproval(server, link, next, "no"), 204);
    await measure("the wait page, declined", () => waitPage(server, second), 302);
    const third = await openSignIn(server);
    const last = await tokenOf(server, third);
    await measure("answer yes, replacing the link's last", () => answerApproval(server, link, last, "yes"), 204);
    await measure("the wait page, finishing again", () => waitPage(server, third), 302);
    expect(rows).toEqual({
      "POST /v1/link/approval": 0,
      "answer yes, the link's first": 3,
      "answer yes, again": 0,
      "the wait page, finishing": 4,
      "answer no, replacing the link's last": 4,
      "the wait page, declined": 0,
      "answer yes, replacing the link's last": 4,
      "the wait page, finishing again": 4,
    });
    // A code and its sign-in write 5 + 4 rows (`credentialWrites.test.ts`); an approval takes the code's place in the link's 20 a
    // Berlin day, and its token exchange is the same 4. So the credential's day computed there, with every code, holds for approvals too.
    expect(rows["answer yes, replacing the link's last"]! + rows["the wait page, finishing again"]!).toBeLessThanOrEqual(5 + 4);
  });
});

