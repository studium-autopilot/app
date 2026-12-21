/**
 * D1 rows written for the files an assistant asks for (docs/connector.md › Limits › D1 rows written a day), as
 * `credentialWrites.test.ts` lists every other authenticated route's: each route and tool call with the rows it writes, and what
 * one credential can add to its D1 day at the files' limits, which with the rest must stay under 8 % of D1 Free's 100,000. The
 * reads of R2 a call takes are the text tools' (the same limiter and budget), counted there.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FILES_HEADER, fileRequestsOf } from "@studium-autopilot/connector/client";
import type { FilePusher, HttpResponse } from "@studium-autopilot/connector";
import { FILES_PER_DAY } from "../../../packages/connector/src/file/fileRules";
import { d1Store, type D1Database } from "./d1Store";
import type { R2BucketLike } from "./r2Text";
import { appCall, connectedStudent, json, testDatabase, testServer } from "./testing";
import { CREDENTIAL_DAY, metered, toolText } from "./testingAttacks";
import { hookedBucket, refreshed, registerDevice, uploadFile } from "./testingFiles";
import { packBytes } from "../../../packages/connector/src/text/testing";

const DAILY_WRITES = 100_000;

let raw: D1Database;
let texts: R2BucketLike;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db: raw, texts, dispose } = await testDatabase()));
afterAll(() => dispose());

describe("the files' routes and calls", () => {
  it("write the rows listed here, and one credential's day with them stays under 8 % of D1 Free's 100,000", async () => {
    const meter = metered(raw);
    // R2 refuses the files' uploads while `refusing.on`.
    const refusing = { on: false };
    const bucket: R2BucketLike = {
      ...hookedBucket(texts, {}),
      put: async (key, value) => (refusing.on && key.startsWith("file/") ? null : texts.put(key, value)),
    };
    // A phone's pushes fail (the service refused, or no credentials): each wake is given back (`unwake`).
    const pusher: FilePusher = { push: async () => "failed" };
    const server = testServer(raw, undefined, {
      store: d1Store(meter.db, bucket),
      files: { sleep: async () => undefined, pusher },
    });
    /** Rows written while `send` runs, R2's read budget left out: that is the text calls' (above). */
    const written = () =>
      [...meter.statements]
        .filter(([sql]) => !sql.includes("r2_reads"))
        .reduce((sum, [, count]) => sum + count.written, 0);
    const rows: Record<string, number> = {};
    const measure = async (name: string, send: () => Promise<HttpResponse | { status: number }>, status: number) => {
      const before = written();
      expect((await send()).status, name).toBe(status);
      rows[name] = written() - before;
    };
    const student = await connectedStudent(server);
    const { link } = student;
    expect(
      (await appCall(server, link, "PUT", "/v1/text", { passed: await packBytes(undefined, link.id, link.key) }))
        .status,
    ).toBe(200);
    const call = (args: Record<string, unknown>) => () => toolText(server, student.access, "get_document", args);
    const listed = async () => fileRequestsOf(json(await appCall(server, link, "GET", "/v1/files"))) ?? [];

    await measure("PUT /v1/files/device", () => registerDevice(server, link, "desktop"), 204);
    await measure("PUT /v1/files/device, the same again", () => registerDevice(server, link, "desktop"), 204);
    await measure("get_document, a new request", call({ document: "9001" }), 200);
    await measure("get_document, again within half a minute", call({ document: "9001" }), 200);
    await measure("GET /v1/files", () => appCall(server, link, "GET", "/v1/files"), 200);
    const [first] = await listed();
    await measure("PUT /v1/files/:id", () => uploadFile(server, link, first?.id as string), 200);
    await measure("get_document, served from the copy", call({ document: "9001" }), 200);
    await measure("get_document, another request", call({ document: "9002" }), 200);
    const [second] = await listed();
    await measure(
      "POST /v1/files/:id/unavailable",
      () =>
        appCall(server, link, "POST", `/v1/files/${second?.id}/unavailable`, {
          body: JSON.stringify({ reason: "failed" }),
        }),
      204,
    );
    server.advance(30_000);
    await measure("get_document, waking a request again", call({ document: "9002" }), 200);
    // Claimed, then released and answered failed.
    refusing.on = true;
    await measure("PUT /v1/files/:id, R2 refuses it", () => uploadFile(server, link, second?.id as string), 503);
    refusing.on = false;
    // A claim whose upload died (written here unmetered, as its claim was above) is woken again a minute on.
    await call({ document: "9003" })();
    const [third] = await listed();
    await raw
      .prepare("UPDATE file_requests SET state = 'claimed', bytes = 1000, answered_at = ?, mark = 'died' WHERE id = ?")
      .bind(server.now(), third?.id)
      .run();
    await raw.prepare("UPDATE file_totals SET stored = stored + 1000").run();
    server.advance(60_000);
    await measure("get_document, waking a claim that never became a copy", call({ document: "9003" }), 200);
    await measure(
      "GET /v1/link, from a build without files",
      () => appCall(server, link, "GET", "/v1/link", { headers: { [FILES_HEADER]: "0" } }),
      200,
    );
    server.advance(3_600_000);
    // The files' part of the hourly sweep alone: the rest of the janitor is `credentialWrites.test.ts`'s.
    const files = d1Store(meter.db, bucket).files;
    await measure(
      "the hourly sweep, three requests and a copy",
      async () => ((await files?.sweep(server.now())) === 3 ? { status: 200 } : { status: 500 }),
      200,
    );
    // An upload that makes room deletes the oldest copies first (`evict`): the same deletion the sweep would make of them, once.
    // The app registers again (the call above ended it), an hour after the last change, and the client refreshes its token.
    expect((await registerDevice(server, link, "desktop")).status).toBe(204);
    const later = await refreshed(server, student);
    for (const document of ["9001", "9002"]) {
      expect((await toolText(server, later.access, "get_document", { document })).status).toBe(200);
      const [request] = await listed();
      expect((await uploadFile(server, link, request?.id as string)).status).toBe(200);
    }
    await measure(
      "an upload's room: two copies evicted",
      async () => ((await files?.evict(Number.MAX_SAFE_INTEGER)) === true ? { status: 200 } : { status: 500 }),
      200,
    );
    // A phone registered an hour on, whose push fails: the new request, then its wake given back.
    server.advance(3_600_000);
    expect((await registerDevice(server, link)).status).toBe(204);
    const phone = await refreshed(server, later);
    await measure(
      "get_document, a new request whose push failed",
      () => toolText(server, phone.access, "get_document", { document: "9001" }),
      200,
    );

    expect(rows).toEqual({
      "PUT /v1/files/device": 1,
      "PUT /v1/files/device, the same again": 0,
      "get_document, a new request": 4,
      "get_document, again within half a minute": 0,
      "GET /v1/files": 0,
      "PUT /v1/files/:id": 3,
      "get_document, served from the copy": 0,
      "get_document, another request": 4,
      "POST /v1/files/:id/unavailable": 1,
      "get_document, waking a request again": 2,
      "PUT /v1/files/:id, R2 refuses it": 4,
      "get_document, waking a claim that never became a copy": 3,
      "GET /v1/link, from a build without files": 1,
      "the hourly sweep, three requests and a copy": 4,
      "an upload's room: two copies evicted": 3,
      "get_document, a new request whose push failed": 5,
    });
    // At the files' limits in D1's UTC day, which holds parts of two Berlin days: 2 × FILES_PER_DAY asks, each the most an ask
    // writes (a new request whose push failed and was given back), each letting the device upload once, at worst a failed upload
    // (more than a stored one or a decline), and each swept (its row, and the sweep's count once a request at worst) or
    // evicted by another's upload instead, which costs no more: a request's deletion counts to the credential that asked it,
    // whichever call makes it, and happens once.
    // The registration changed once an hour, ended between by a call without the announcement, and its address forgotten once
    // between (one row, as a registration). Then with the rest, under 8 %.
    const ask = Math.max(
      rows["get_document, a new request"]!,
      rows["get_document, waking a claim that never became a copy"]!,
      rows["get_document, a new request whose push failed"]!,
    );
    const upload = Math.max(rows["PUT /v1/files/:id"]!, rows["PUT /v1/files/:id, R2 refuses it"]!);
    const swept = (rows["the hourly sweep, three requests and a copy"]! - 1) / 3 + 1;
    expect((rows["an upload's room: two copies evicted"]! - 1) / 2 + 1).toBeLessThanOrEqual(swept);
    const filesDay =
      2 * FILES_PER_DAY * (ask + upload + swept) +
      24 * (2 * rows["PUT /v1/files/device"]! + rows["GET /v1/link, from a build without files"]!);
    const day = CREDENTIAL_DAY + filesDay;
    console.log(
      `the files at their limits: ${filesDay} rows a UTC day; one credential at every limit: ${day}, ${((100 * day) / DAILY_WRITES).toFixed(3)} % of D1 Free's ${DAILY_WRITES}`,
    );
    expect(filesDay).toBe(446);
    expect(day).toBeLessThan(0.08 * DAILY_WRITES);
  });
});
