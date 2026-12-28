/**
 * The copies' objects in R2 and their rows in D1 under writes at once (docs/connector.md › Files › Deletion): a copy is named by its
 * claim, so whatever deletes rows deletes only the copies those rows named and only the rows still naming them. A request asked
 * anew while another call drops the old one keeps its copy; Alle trennen und löschen leaves a request stored meanwhile with its copy
 * for the hourly sweep, which deletes it with its row; an eviction takes as many of the oldest copies as it needs.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { sealFile } from "@studium-autopilot/connector/client";
import { AGAIN_MS } from "../../../packages/connector/src/file/fileRules";
import { d1Files } from "./d1Files";
import type { D1Database } from "./d1Store";
import { appCall, platform, testDatabase } from "./testing";
import {
  copiesOf,
  deviceAnswers,
  deviceFile,
  fileOf,
  fileServer,
  fileStudent,
  getDocument,
  hookedBucket,
  listed,
  refreshed,
  uploadFile,
} from "./testingFiles";
import type { R2BucketLike } from "./r2Packs";

const HOUR_MS = 3_600_000;

/** A database of each test's own: the sweep's counts are the test's alone. */
let own: { db: D1Database; texts: R2BucketLike; dispose(): Promise<void> };
beforeEach(async () => void (own = await testDatabase()));
afterEach(() => own.dispose());

/** A server on the database whose R2 deletes run `racing` first, once: another request acting while R2 deletes. */
function racingWorld() {
  const race: { run: (() => Promise<void>) | null } = { run: null };
  const bucket = hookedBucket(own.texts, {
    delete: async () => {
      const run = race.run;
      race.run = null;
      await run?.();
    },
  });
  return { world: fileServer(own.db, bucket), bucket, race };
}

const counts = async () => ({
  totals: await own.db.prepare("SELECT live, stored FROM file_totals").first(),
  table: await own.db.prepare("SELECT COUNT(*) AS live, COALESCE(SUM(bytes), 0) AS stored FROM file_requests").first(),
});

describe("a copy deleted with its row", () => {
  it("is only the one the row named: a call dropping a request that ran out leaves the copy of the request asked anew meanwhile", async () => {
    const { world, bucket, race } = racingWorld();
    let student = await fileStudent(world.server, "desktop");
    await getDocument(world.server, student);
    const [entry] = await listed(world.server, student.link);
    const id = entry?.id as string;
    expect((await uploadFile(world.server, student.link, id)).status).toBe(200);
    world.server.advance(HOUR_MS);
    student = await refreshed(world.server, student);
    // While R2 deletes the copy this call read, another call drops the request too, asks for it anew, and the device uploads.
    race.run = async () => {
      await getDocument(world.server, student);
      expect((await uploadFile(world.server, student.link, id)).status).toBe(200);
    };
    expect(await d1Files(own.db, bucket).drop(id, student.link.id, world.server.now())).toBe(true);
    expect(await copiesOf(own.texts, id)).toHaveLength(1);
    const served = await getDocument(world.server, student);
    expect(served.error).toBeNull();
    expect(fileOf(served.result)).not.toBeNull();
  });

  it("Alle trennen und löschen deletes the requests it read; one stored meanwhile stays with its copy until the hourly sweep", async () => {
    const { world, race } = racingWorld();
    const student = await fileStudent(world.server, "desktop");
    await getDocument(world.server, student);
    const [first] = await listed(world.server, student.link);
    expect((await uploadFile(world.server, student.link, first?.id as string)).status).toBe(200);
    let later = "";
    race.run = async () => {
      await getDocument(world.server, student, { document: "9002" });
      const [entry] = await listed(world.server, student.link);
      later = entry?.id as string;
      expect((await uploadFile(world.server, student.link, later)).status).toBe(200);
    };
    expect((await appCall(world.server, student.link, "DELETE", "/v1/link")).status).toBe(204);
    expect(await copiesOf(own.texts, first?.id as string)).toEqual([]);
    expect(await own.db.prepare("SELECT state FROM file_requests WHERE id = ?").bind(later).first()).toEqual({
      state: "stored",
    });
    const after = await counts();
    expect(after.totals).toEqual(after.table);
    // The sweep keeps a copy its row names, and takes both once the request's hour is over.
    expect((await world.server.connector.sweepExpired()).files).toBe(0);
    expect(await copiesOf(own.texts, later)).toHaveLength(1);
    world.server.advance(HOUR_MS);
    expect((await world.server.connector.sweepExpired()).files).toBe(1);
    expect(await copiesOf(own.texts, later)).toEqual([]);
    expect(await own.db.prepare("SELECT COUNT(*) AS n FROM file_requests WHERE id = ?").bind(later).first()).toEqual({
      n: 0,
    });
  });
});

describe("a copy that doesn't open under K", () => {
  it("goes with its count: the call says unreadable, the next within AGAIN_MS failed, and after it the phone is asked anew", async () => {
    const world = fileServer(own.db, own.texts);
    const student = await fileStudent(world.server);
    let id = "";
    // During the first call's wait the device uploads a copy of the right length sealed under another key.
    world.during.act = async () => {
      world.during.act = async () => undefined;
      const [entry] = await listed(world.server, student.link);
      id = entry?.id as string;
      const file = deviceFile();
      const sealed = await sealFile(
        platform,
        new Uint8Array(randomBytes(32)),
        student.link.id,
        id,
        file.about,
        file.file,
      );
      expect((await appCall(world.server, student.link, "PUT", `/v1/files/${id}`, { passed: sealed })).status).toBe(
        200,
      );
    };
    expect((await getDocument(world.server, student)).error?.reason).toBe("unreadable");
    expect(await copiesOf(own.texts, id)).toEqual([]);
    expect(await counts()).toEqual({ totals: { live: 1, stored: 0 }, table: { live: 1, stored: 0 } });
    expect((await getDocument(world.server, student)).error?.reason).toBe("failed");
    world.server.advance(AGAIN_MS);
    const pushes = world.pushes.length;
    world.during.act = async () => {
      world.during.act = async () => undefined;
      await deviceAnswers(world.server, student.link);
    };
    const again = await getDocument(world.server, student);
    expect([again.error, world.pushes.length]).toEqual([null, pushes + 1]);
    expect(fileOf(again.result)).not.toBeNull();
  });
});

describe("eviction", () => {
  it("takes as many of the oldest copies as the upload needs, past 32 small ones, and keeps the counts", async () => {
    const now = Date.UTC(2026, 10, 16, 12);
    const ids = Array.from({ length: 40 }, (_, i) => `copy-${String(i).padStart(2, "0")}`);
    for (const [i, id] of ids.entries()) {
      await own.db
        .prepare(
          "INSERT INTO file_requests (id, link_id, expires_at, pushed_at, request, state, bytes, answered_at, mark) VALUES (?, 'link', ?, ?, 'AAAA', 'stored', 1000, ?, 'm')",
        )
        .bind(id, now + HOUR_MS, now, now + i)
        .run();
      await own.texts.put(`file/${id}/m`, new Uint8Array(1_000));
    }
    await own.db.prepare("UPDATE file_totals SET live = 40, stored = 40000").run();
    expect(await d1Files(own.db, own.texts).evict(35_000)).toBe(true);
    const left = ids.slice(35);
    expect(
      (await own.db.prepare("SELECT id FROM file_requests ORDER BY id").all<{ id: string }>()).results.map(
        (row) => row.id,
      ),
    ).toEqual(left);
    expect((await own.texts.list({ prefix: "file/", limit: 1_000 })).objects.map((object) => object.key)).toEqual(
      left.map((id) => `file/${id}/m`),
    );
    expect(await own.db.prepare("SELECT live, stored FROM file_totals").first()).toEqual({ live: 5, stored: 5_000 });
  });
});
