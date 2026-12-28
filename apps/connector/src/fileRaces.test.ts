/**
 * The file requests' caps under requests at once (docs/connector.md › Files › Limits), on Miniflare's D1 and R2: one request and
 * one count for asks at once, one copy for uploads at once, everyone's uploads of a UTC day, requests and stored bytes checked by
 * the statement that writes; the oldest copies make room; and `live` and `stored` count exactly what the table holds after every
 * kind of write, the hourly sweep's included.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MAX_STORED, UPLOADS_PER_DAY } from "@studium-autopilot/connector";
import { MAX_WAITING } from "../../../packages/connector/src/file/fileRules";
import type { D1Database, D1Statement } from "./d1Store";
import type { R2BucketLike } from "./r2Packs";
import { FILES_HEADER } from "@studium-autopilot/connector/client";
import { appCall, testDatabase } from "./testing";
import { metered } from "./testingAttacks";
import {
  copiesOf,
  deviceAnswers,
  deviceFile,
  FCM,
  fileOf,
  fileServer,
  fileStudent,
  getDocument,
  hookedBucket,
  listed,
  registerDevice,
  uploadFile,
  type FileServer,
} from "./testingFiles";

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

let db: D1Database;
let texts: R2BucketLike;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, texts, dispose } = await testDatabase()));
afterAll(() => dispose());

/** `count` requests of one student's link, each for another page of the first document, waiting for the Windows app. */
async function requests(world: FileServer, count: number) {
  const student = await fileStudent(world.server, "desktop");
  for (let page = 1; page <= count; page++)
    await getDocument(world.server, student, { document: "9001", pages: `${page}` });
  return { student, ids: (await listed(world.server, student.link)).map((entry) => entry.id) };
}

/** The counts against the table: they must agree after any writes. */
async function counted(on: D1Database = db) {
  const totals = await on.prepare("SELECT live, stored FROM file_totals").first();
  const table = await on
    .prepare("SELECT COUNT(*) AS live, COALESCE(SUM(bytes), 0) AS stored FROM file_requests")
    .first();
  return { totals, table };
}

/** `on`, whose batch that wakes a request (`files.wake`) runs `hook.act` first, once: the device acting while a call wakes. */
function beforeWake(on: D1Database, hook: { act: (() => Promise<void>) | null }): D1Database {
  let waking = false;
  return {
    prepare(sql) {
      if (sql.includes("SET state = 'waiting', reason = NULL")) waking = true;
      return on.prepare(sql);
    },
    async batch(statements) {
      const act = waking ? hook.act : null;
      waking = false;
      if (act) {
        hook.act = null;
        await act();
      }
      return on.batch(statements);
    },
  };
}

describe("at once", () => {
  it("20 asks for one file write one request, count one and wake once", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    await Promise.all(Array.from({ length: 20 }, () => getDocument(world.server, student)));
    expect((await listed(world.server, student.link)).length).toBe(1);
    expect(await db.prepare("SELECT files_today FROM links WHERE id = ?").bind(student.link.id).first()).toEqual({
      files_today: 1,
    });
    expect(world.pushes).toHaveLength(1);
  });

  it("20 uploads for one request store one copy, counted once", async () => {
    const world = fileServer(db, texts);
    const { student, ids } = await requests(world, 1);
    const before = await db
      .prepare("SELECT stored, uploads FROM file_totals")
      .first<{ stored: number; uploads: number }>();
    const answers = await Promise.all(
      Array.from({ length: 20 }, () => uploadFile(world.server, student.link, ids[0] as string)),
    );
    expect(answers.filter((answer) => answer.status === 200)).toHaveLength(1);
    expect(answers.filter((answer) => answer.status === 404)).toHaveLength(19);
    const row = await db
      .prepare("SELECT state, bytes FROM file_requests WHERE id = ?")
      .bind(ids[0])
      .first<{ state: string; bytes: number }>();
    expect(row?.state).toBe("stored");
    expect(await db.prepare("SELECT stored, uploads FROM file_totals").first()).toEqual({
      stored: (before?.stored ?? 0) + (row?.bytes ?? 0),
      uploads: (before?.uploads ?? 0) + 1,
    });
  });

  it("everyone's uploads stop at the day's cap, by the statement that claims: of 4 at once with one left, one goes", async () => {
    const world = fileServer(db, texts);
    const { student, ids } = await requests(world, 4);
    await db
      .prepare("UPDATE file_totals SET upload_day = ?, uploads = ?")
      .bind(Math.floor(world.server.now() / DAY_MS), UPLOADS_PER_DAY - 1)
      .run();
    const answers = await Promise.all(ids.map((id) => uploadFile(world.server, student.link, id)));
    expect(answers.map((answer) => answer.status).sort()).toEqual([200, 503, 503, 503]);
    expect(
      answers
        .filter((answer) => answer.status === 503)
        .every((answer) => JSON.parse(answer.body).error === "uploads_today"),
    ).toBe(true);
    await db.prepare("UPDATE file_totals SET upload_day = 0, uploads = 0").run();
  });

  it("serves a file uploaded while the push was on the way even when the push fails, and waits on a claim started meanwhile", async () => {
    const sent = deviceFile(40_000);
    let onPush: () => Promise<void> = async () => undefined;
    const world = fileServer(db, texts, { pusher: { push: async () => (await onPush(), "failed") } });
    const student = await fileStudent(world.server);
    onPush = async () => void (await deviceAnswers(world.server, student.link, { file: sent }));
    const uploaded = await getDocument(world.server, student);
    expect([uploaded.error, world.sleeps.length]).toEqual([null, 0]);
    expect(fileOf(uploaded.result)).toEqual(sent.file);
    // An upload claimed during the failed push is waited on; if it never lands, the call answers device_unreachable, never pending_tap.
    let claimId = "";
    onPush = async () => {
      const [entry] = await listed(world.server, student.link);
      claimId = entry?.id ?? "";
      await db
        .prepare("UPDATE file_requests SET state = 'claimed', answered_at = ? WHERE id = ?")
        .bind(world.server.now(), claimId)
        .run();
    };
    const stalled = await getDocument(world.server, student, { document: "9002" });
    expect([stalled.error?.reason, world.sleeps.length > 0]).toEqual(["device_unreachable", true]);
    await db.prepare("DELETE FROM file_requests WHERE id = ?").bind(claimId).run();
    await db.prepare("UPDATE file_totals SET live = live - 1").run();
  });

  it("serves a file the Windows app stored while a call woke its request, rather than answering device_unreachable", async () => {
    const sent = deviceFile(40_000);
    const hook: { act: (() => Promise<void>) | null } = { act: null };
    const world = fileServer(db, texts, { store: beforeWake(db, hook) });
    const student = await fileStudent(world.server, "desktop");
    expect((await getDocument(world.server, student)).error?.reason).toBe("device_unreachable");
    hook.act = async () => void (await deviceAnswers(world.server, student.link, { file: sent }));
    const served = await getDocument(world.server, student);
    expect([served.error, hook.act, world.sleeps.length]).toEqual([null, null, 0]);
    expect(fileOf(served.result)).toEqual(sent.file);
  });
});

describe("a registration", () => {
  it("a call from a build without files ends the registration it read, not the one the updated app made meanwhile", async () => {
    // The old build's clear runs only after the new build's registration: both calls at once, as when the app updates.
    let hold: (() => Promise<void>) | null = null;
    const meter = metered(db);
    const held = (statement: D1Statement): D1Statement => ({
      ...statement,
      bind: (...values) => held(statement.bind(...values)),
      run: async () => {
        const first = hold;
        hold = null;
        await first?.();
        return statement.run();
      },
    });
    const store: D1Database = {
      ...meter.db,
      prepare: (sql) =>
        /SET file_kind = NULL, file_push = NULL/.test(sql) ? held(meter.db.prepare(sql)) : meter.db.prepare(sql),
    };
    const world = fileServer(db, texts, { store });
    const student = await fileStudent(world.server);
    world.server.advance(HOUR_MS);
    const kind = async () =>
      (await db.prepare("SELECT file_kind FROM links WHERE id = ?").bind(student.link.id).first())?.file_kind;
    const oldBuild = () => appCall(world.server, student.link, "GET", "/v1/link", { headers: { [FILES_HEADER]: "0" } });
    hold = async () => void expect((await registerDevice(world.server, student.link, FCM)).status).toBe(204);
    expect((await oldBuild()).status).toBe(200);
    expect(await kind()).toBe("fcm");
    // Without a registration between, the old build's call ends the one it read.
    expect((await oldBuild()).status).toBe(200);
    expect(await kind()).toBeNull();
  });
});

describe("everyone's caps", () => {
  it("at everyone's cap of requests a new one is busy", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    const live = await db.prepare("SELECT live FROM file_totals").first<{ live: number }>();
    await db.prepare("UPDATE file_totals SET live = ?").bind(MAX_WAITING).run();
    const { error } = await getDocument(world.server, student);
    await db
      .prepare("UPDATE file_totals SET live = ?")
      .bind(live?.live ?? 0)
      .run();
    expect(error).toMatchObject({ code: "upstream_unavailable", reason: "busy" });
    expect(world.pushes).toHaveLength(0);
  });

  it("at the storage cap the oldest copies go to make room; with none to delete, 503 files_full", async () => {
    const own = await testDatabase();
    try {
      const world = fileServer(own.db, own.texts);
      const { student, ids } = await requests(world, 3);
      expect((await uploadFile(world.server, student.link, ids[0] as string, deviceFile(40_000))).status).toBe(200);
      world.server.advance(1_000);
      expect((await uploadFile(world.server, student.link, ids[1] as string, deviceFile(40_000))).status).toBe(200);
      const full = MAX_STORED - 1_000;
      await own.db.prepare("UPDATE file_totals SET stored = ?").bind(full).run();
      expect((await uploadFile(world.server, student.link, ids[2] as string, deviceFile(40_000))).status).toBe(200);
      // The oldest went, row and object; the younger stays.
      expect(await own.db.prepare("SELECT COUNT(*) AS n FROM file_requests WHERE id = ?").bind(ids[0]).first()).toEqual(
        { n: 0 },
      );
      expect(await copiesOf(own.texts, ids[0] as string)).toEqual([]);
      expect(await own.db.prepare("SELECT state FROM file_requests WHERE id = ?").bind(ids[1]).first()).toEqual({
        state: "stored",
      });
      // Nothing left to make room with: the counts at the cap and no stored copy to delete.
      await own.db.prepare("UPDATE file_totals SET stored = ?").bind(MAX_STORED).run();
      await own.db.prepare("DELETE FROM file_requests WHERE state = 'stored'").run();
      await getDocument(world.server, student, { document: "9002" });
      const [fourth] = await listed(world.server, student.link);
      const refused = await uploadFile(world.server, student.link, fourth?.id as string);
      expect([refused.status, JSON.parse(refused.body).error]).toEqual([503, "files_full"]);
    } finally {
      await own.dispose();
    }
  });
});

describe("the counts", () => {
  it("count exactly what the table holds after asks, wakes, uploads, a decline, a failed upload, a deletion and the sweep", async () => {
    const own = await testDatabase();
    try {
      const world = fileServer(own.db, own.texts);
      const { student, ids } = await requests(world, 4);
      expect((await uploadFile(world.server, student.link, ids[0] as string)).status).toBe(200);
      expect((await deviceAnswers(world.server, student.link, { reason: "too_large" })).length).toBe(3);
      world.server.advance(30_000);
      await getDocument(world.server, student, { document: "9001", pages: "2" });
      const other = await requests(world, 2);
      expect((await uploadFile(world.server, other.student.link, other.ids[0] as string)).status).toBe(200);
      const after = await counted(own.db);
      expect(after.table?.live).toBe(6);
      expect(after.totals).toEqual(after.table);
      // Alle trennen und löschen for the other link: its rows and copy off the counts.
      expect((await appCall(world.server, other.student.link, "DELETE", "/v1/link")).status).toBe(204);
      const deleted = await counted(own.db);
      expect(deleted.table?.live).toBe(4);
      expect(deleted.totals).toEqual(deleted.table);
      // An hour on, the hourly janitor takes the rest, objects first.
      world.server.advance(HOUR_MS);
      expect((await world.server.connector.sweepExpired()).files).toBe(4);
      expect(await counted(own.db)).toEqual({ totals: { live: 0, stored: 0 }, table: { live: 0, stored: 0 } });
      expect(await copiesOf(own.texts, ids[0] as string)).toEqual([]);
    } finally {
      await own.dispose();
    }
  });

  it("the sweep keeps rows and copies R2 couldn't delete, counted, and the next run takes them", async () => {
    const own = await testDatabase();
    try {
      const r2 = { down: false };
      const world = fileServer(
        own.db,
        hookedBucket(own.texts, { delete: async () => (r2.down ? Promise.reject(new Error("R2 down")) : undefined) }),
      );
      const { student, ids } = await requests(world, 2);
      expect((await uploadFile(world.server, student.link, ids[0] as string)).status).toBe(200);
      const stored = await own.db
        .prepare("SELECT bytes FROM file_requests WHERE id = ?")
        .bind(ids[0])
        .first<{ bytes: number }>();
      world.server.advance(HOUR_MS);
      r2.down = true;
      expect((await world.server.connector.sweepExpired()).files).toBeNull();
      expect(await counted(own.db)).toEqual({
        totals: { live: 2, stored: stored?.bytes },
        table: { live: 2, stored: stored?.bytes },
      });
      expect(await copiesOf(own.texts, ids[0] as string)).toHaveLength(1);
      r2.down = false;
      expect((await world.server.connector.sweepExpired()).files).toBe(2);
      expect(await counted(own.db)).toEqual({ totals: { live: 0, stored: 0 }, table: { live: 0, stored: 0 } });
      expect(await copiesOf(own.texts, ids[0] as string)).toEqual([]);
    } finally {
      await own.dispose();
    }
  });
});
