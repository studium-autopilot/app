/**
 * The file requests' routes (docs/connector.md › Files): the device's registration and its checks; `files_off` without the bucket;
 * an upload's length checks, its request only the link's own and only while it waits; an upload R2 refuses answers the request
 * `failed` and leaves no object, one whose request goes while it streams leaves none either, or, where R2 fails to delete it, none
 * after the next hourly sweep; Alle trennen und löschen deletes the copies first; and nothing in D1 or R2 says what was asked, what
 * the file is or where the phone is.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FILES_HEADER, MAX_FILE_BYTES } from "@studium-autopilot/connector/client";
import { TEXT_SOURCES } from "../../../packages/connector/src/text/testing";
import type { D1Database } from "./d1Store";
import type { R2BucketLike } from "./r2Packs";
import { appCall, base64url, dumpOf, json, linkDevice, request, testDatabase, testServer } from "./testing";
import {
  copiesOf,
  deviceFile,
  fileServer,
  fileStudent,
  getDocument,
  hookedBucket,
  listed,
  registerDevice,
  uploadFile,
  type FileServer,
} from "./testingFiles";

let db: D1Database;
let texts: R2BucketLike;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, texts, dispose } = await testDatabase()));
afterAll(() => dispose());

/** A student whose phone was asked for the first document and didn't answer: the request waits. */
async function waitingRequest(world: FileServer) {
  const student = await fileStudent(world.server, "desktop");
  await getDocument(world.server, student);
  const [entry] = await listed(world.server, student.link);
  if (!entry) throw new Error("no request");
  return { student, id: entry.id };
}

const objectsOf = (id: string) => copiesOf(texts, id);
const totals = () => db.prepare("SELECT live, stored FROM file_totals").first<{ live: number; stored: number }>();

describe("PUT /v1/files/device", () => {
  it("needs the announcement, a known kind and for a push service an address sealed under K", async () => {
    const { server } = fileServer(db, texts);
    const link = await linkDevice(server);
    const call = (body: unknown, headers: Record<string, string> = { [FILES_HEADER]: "1" }) =>
      appCall(server, link, "PUT", "/v1/files/device", { body: JSON.stringify(body), headers });
    expect(json(await call({ kind: "apns" }, {}))).toEqual({ error: "files_header_required" });
    for (const body of [
      { kind: "carrier-pigeon" },
      { kind: "desktop", push: base64url(new Uint8Array(60)) },
      { kind: "fcm", push: "not base64!" },
      { kind: "fcm", push: base64url(new Uint8Array(20)) },
      { kind: "apns", push: base64url(new Uint8Array(400)) },
    ]) {
      expect((await call(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(await db.prepare("SELECT file_kind FROM links WHERE id = ?").bind(link.id).first()).toEqual({
      file_kind: null,
    });
  });

  it("changes at most once an hour; the same again writes nothing; DELETE ends it", async () => {
    const { server } = fileServer(db, texts);
    const link = await linkDevice(server);
    expect((await registerDevice(server, link, "desktop")).status).toBe(204);
    expect((await registerDevice(server, link, "desktop")).status).toBe(204);
    const soon = await registerDevice(server, link);
    expect([soon.status, json(soon).retry_after]).toEqual([429, 3600]);
    server.advance(3_600_000);
    expect((await registerDevice(server, link)).status).toBe(204);
    expect(await db.prepare("SELECT file_kind FROM links WHERE id = ?").bind(link.id).first()).toEqual({
      file_kind: "apns",
    });
    expect((await appCall(server, link, "DELETE", "/v1/files/device")).status).toBe(204);
    expect(await db.prepare("SELECT file_kind, file_push FROM links WHERE id = ?").bind(link.id).first()).toEqual({
      file_kind: null,
      file_push: null,
    });
  });
});

describe("without the R2 bucket", () => {
  it("every route answers 503 files_off", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    link.app = { ...link.app, [FILES_HEADER]: "1" };
    for (const [method, path] of [
      ["PUT", "/v1/files/device"],
      ["DELETE", "/v1/files/device"],
      ["GET", "/v1/files"],
      ["PUT", `/v1/files/${"a".repeat(22)}`],
      ["POST", `/v1/files/${"a".repeat(22)}/unavailable`],
    ] as const) {
      const answer = await appCall(server, link, method, path, {
        body: JSON.stringify({ kind: "desktop", reason: "failed" }),
      });
      expect([answer.status, json(answer).error], `${method} ${path}`).toEqual([503, "files_off"]);
    }
  });
});

describe("PUT /v1/files/<id>", () => {
  it("refuses a body without a length, past the cap or too short, before anything is claimed", async () => {
    const world = fileServer(db, texts);
    const { student, id } = await waitingRequest(world);
    const call = (headers: Record<string, string>, passed?: Uint8Array) =>
      world.server.connector.fetch(
        request({
          method: "PUT",
          path: `/v1/files/${id}`,
          headers: { authorization: `Bearer ${student.link.credential}`, ...student.link.app, ...headers },
          ...(passed ? { passed } : {}),
        }),
      );
    expect((await call({})).status).toBe(411);
    expect((await call({ "content-length": `${2 * MAX_FILE_BYTES}` })).status).toBe(413);
    expect((await call({ "content-length": "20" }, new Uint8Array(20))).status).toBe(400);
    expect(await db.prepare("SELECT state, bytes FROM file_requests WHERE id = ?").bind(id).first()).toEqual({
      state: "waiting",
      bytes: null,
    });
  });

  it("takes only the link's own waiting request: another link's, an unknown one and an answered one are 404", async () => {
    const world = fileServer(db, texts);
    const { student, id } = await waitingRequest(world);
    const other = await fileStudent(world.server, "desktop");
    expect((await uploadFile(world.server, other.link, id)).status).toBe(404);
    expect((await uploadFile(world.server, student.link, "b".repeat(22))).status).toBe(404);
    expect((await uploadFile(world.server, student.link, id)).status).toBe(200);
    expect((await uploadFile(world.server, student.link, id)).status).toBe(404);
    const declined = (body: unknown) =>
      appCall(world.server, student.link, "POST", `/v1/files/${id}/unavailable`, { body: JSON.stringify(body) });
    expect((await declined({ reason: "because" })).status).toBe(400);
    expect((await declined({ reason: "failed" })).status).toBe(404);
  });

  it("an upload R2 refuses leaves no object, gives its bytes back and answers the request failed: another try takes a wake", async () => {
    const failing: R2BucketLike = {
      ...hookedBucket(texts, {}),
      put: async (key, value) => (key.startsWith("file/") ? null : texts.put(key, value)),
    };
    const world = fileServer(db, failing);
    const { student, id } = await waitingRequest(world);
    const before = await totals();
    expect((await uploadFile(world.server, student.link, id)).status).toBe(503);
    expect(await objectsOf(id)).toEqual([]);
    expect(await totals()).toEqual(before);
    expect(await db.prepare("SELECT state, reason FROM file_requests WHERE id = ?").bind(id).first()).toEqual({
      state: "unavailable",
      reason: "failed",
    });
    // No upload again without a call: within half a minute the call answers failed, after it the call's wake counts as one of the day's.
    expect((await uploadFile(world.server, student.link, id)).status).toBe(404);
    expect((await getDocument(world.server, student)).error?.reason).toBe("failed");
    const day = () =>
      db.prepare("SELECT files_today FROM links WHERE id = ?").bind(student.link.id).first<{ files_today: number }>();
    const counted = (await day())?.files_today ?? 0;
    world.server.advance(30_000);
    await getDocument(world.server, student);
    expect((await day())?.files_today).toBe(counted + 1);
    expect(await db.prepare("SELECT state FROM file_requests WHERE id = ?").bind(id).first()).toEqual({
      state: "waiting",
    });
  });

  it("a claim whose upload died holds its request until a call wakes it a minute on, counted as one of the day's", async () => {
    const world = fileServer(db, texts);
    const { student, id } = await waitingRequest(world);
    const now = world.server.now();
    await db
      .prepare("UPDATE file_requests SET state = 'claimed', bytes = 1000, answered_at = ?, mark = 'died' WHERE id = ?")
      .bind(now, id)
      .run();
    await db.prepare("UPDATE file_totals SET stored = stored + 1000").run();
    const before = await totals();
    world.server.advance(60_000);
    expect((await uploadFile(world.server, student.link, id)).status).toBe(404);
    const counted =
      (
        await db
          .prepare("SELECT files_today FROM links WHERE id = ?")
          .bind(student.link.id)
          .first<{ files_today: number }>()
      )?.files_today ?? 0;
    await getDocument(world.server, student);
    expect(await db.prepare("SELECT state, bytes FROM file_requests WHERE id = ?").bind(id).first()).toEqual({
      state: "waiting",
      bytes: null,
    });
    expect(await db.prepare("SELECT files_today FROM links WHERE id = ?").bind(student.link.id).first()).toEqual({
      files_today: counted + 1,
    });
    expect(await totals()).toEqual({ live: before?.live, stored: (before?.stored ?? 0) - 1000 });
    expect((await uploadFile(world.server, student.link, id)).status).toBe(200);
  });

  it("an upload whose link is deleted while it streams deletes its object again; where R2 fails to, the next hourly sweep does", async () => {
    const hooks: { put?: (() => Promise<void>) | undefined; delete?: (() => Promise<void>) | undefined } = {};
    const world = fileServer(
      db,
      hookedBucket(texts, {
        put: () => hooks.put?.() ?? Promise.resolve(),
        delete: () => hooks.delete?.() ?? Promise.resolve(),
      }),
    );
    const deleting = async () =>
      void expect((await appCall(world.server, student.link, "DELETE", "/v1/link")).status).toBe(204);
    let { student, id } = await waitingRequest(world);
    hooks.put = deleting;
    expect((await uploadFile(world.server, student.link, id)).status).toBe(404);
    expect(await objectsOf(id)).toEqual([]);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM file_requests WHERE id = ?").bind(id).first()).toEqual({ n: 0 });
    // Again, R2 failing to delete the late copy: it stays without a row, the route says so, and the next sweep deletes it.
    hooks.put = undefined;
    ({ student, id } = await waitingRequest(world));
    hooks.put = async () => {
      await deleting();
      hooks.delete = async () => Promise.reject(new Error("R2 down"));
    };
    expect((await uploadFile(world.server, student.link, id)).status).toBe(404);
    expect(world.alerts).toContainEqual({ alert: "failed", endpoint: "/v1/files" });
    expect(await objectsOf(id)).toHaveLength(1);
    [hooks.put, hooks.delete] = [undefined, undefined];
    expect(await world.server.connector.sweepExpired()).toMatchObject({ files: expect.any(Number) });
    expect(await objectsOf(id)).toEqual([]);
  });
});

describe("Alle trennen und löschen", () => {
  it("deletes the link's copies and requests before its rows; with R2 failing, 503 and everything stays", async () => {
    const world = fileServer(db, texts);
    const { student, id } = await waitingRequest(world);
    expect((await uploadFile(world.server, student.link, id)).status).toBe(200);
    const failing = fileServer(db, hookedBucket(texts, { delete: async () => Promise.reject(new Error("R2 down")) }));
    expect((await appCall(failing.server, student.link, "DELETE", "/v1/link")).status).toBe(503);
    expect(await objectsOf(id)).toHaveLength(1);
    expect((await appCall(world.server, student.link, "DELETE", "/v1/link")).status).toBe(204);
    expect(await objectsOf(id)).toEqual([]);
    expect(
      await db.prepare("SELECT COUNT(*) AS n FROM file_requests WHERE link_id = ?").bind(student.link.id).first(),
    ).toEqual({ n: 0 });
  });
});

describe("what a copy of D1 and R2 holds", () => {
  it("no document id, title, file name, file content or push token, only sealed blobs and the request's HMAC id", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    const file = deviceFile(5_000);
    world.during.act = async () => {
      for (const entry of await listed(world.server, student.link))
        await uploadFile(world.server, student.link, entry.id, file);
    };
    expect((await getDocument(world.server, student, { document: "9001", pages: "2-3" })).error).toBeNull();
    const dump = await dumpOf(db, ["links", "file_requests", "file_totals"]);
    const [entry] = (
      await db.prepare("SELECT id FROM file_requests WHERE link_id = ?").bind(student.link.id).all<{ id: string }>()
    ).results;
    const [key] = await objectsOf(entry?.id as string);
    const object = await texts.get(key as string);
    const stored = Buffer.from(await (object?.arrayBuffer?.() ?? Promise.resolve(new ArrayBuffer(0)))).toString(
      "latin1",
    );
    for (const secret of [
      '"document":"9001"',
      TEXT_SOURCES[0]?.title as string,
      "Testfolien 3.pdf",
      "%PDF",
      "ab".repeat(32),
      base64url(student.link.key),
      Buffer.from(file.file).toString("base64").slice(0, 40),
    ]) {
      expect(dump.includes(secret), secret).toBe(false);
      expect(stored.includes(secret), secret).toBe(false);
    }
    expect(stored.length).toBeGreaterThan(file.file.length);
  });
});
