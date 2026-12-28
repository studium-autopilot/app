/**
 * The days of the files' counts on D1 (`d1Files.ts`, docs/connector.md › Files › Limits): a link's requests a Berlin day and
 * everyone's uploads a UTC day. A write stamped with an earlier day than the row's (read before midnight, committed after another
 * write of the new day) is decided on the new day: admitted only while that day has room, and counted on it, so no write passes
 * uncounted and the day never moves back.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { d1Files } from "./d1Files";
import type { D1Database } from "./d1Store";
import type { R2BucketLike } from "./r2Packs";
import { testDatabase } from "./testing";
import { fileServer, fileStudent } from "./testingFiles";

let db: D1Database;
let texts: R2BucketLike;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, texts, dispose } = await testDatabase()));
afterAll(() => dispose());

const MONDAY = "2026-11-16";
const TUESDAY = "2026-11-17";
const PER_DAY = 20;
const counted = (linkId: string) =>
  db.prepare("SELECT file_day, files_today FROM links WHERE id = ?").bind(linkId).first();

async function link() {
  const world = fileServer(db, texts);
  const student = await fileStudent(world.server, "desktop");
  return { now: world.server.now(), linkId: student.link.id };
}

describe("a link's requests of a Berlin day", () => {
  const ask = (linkId: string, id: string, now: number, day: string) =>
    d1Files(db, texts).ask(
      { id, linkId, sealed: new Uint8Array(64).fill(1), expiresAt: now + 3_600_000, mark: `mark-${id}` },
      { now, day, perDay: PER_DAY, maxWaiting: 1_000 },
    );

  it("a request stamped Monday after Tuesday's last is refused and leaves Tuesday's count", async () => {
    const { now, linkId } = await link();
    await db
      .prepare("UPDATE links SET file_day = ?, files_today = ? WHERE id = ?")
      .bind(TUESDAY, PER_DAY, linkId)
      .run();
    expect(await ask(linkId, "request-monday-late", now, MONDAY)).toBe("limited");
    expect(await counted(linkId)).toEqual({ file_day: TUESDAY, files_today: PER_DAY });
  });

  it("one stamped Monday with room left on Tuesday goes in, counted on Tuesday", async () => {
    const { now, linkId } = await link();
    await db
      .prepare("UPDATE links SET file_day = ?, files_today = ? WHERE id = ?")
      .bind(TUESDAY, PER_DAY - 1, linkId)
      .run();
    expect(await ask(linkId, "request-monday-room", now, MONDAY)).toBe("asked");
    expect(await counted(linkId)).toEqual({ file_day: TUESDAY, files_today: PER_DAY });
    expect(await ask(linkId, "request-tuesday", now, TUESDAY)).toBe("limited");
  });

  it("a wake stamped Monday after Tuesday's last is refused and leaves Tuesday's count", async () => {
    const { now, linkId } = await link();
    expect(await ask(linkId, "request-to-wake", now, TUESDAY)).toBe("asked");
    await db.prepare("UPDATE links SET files_today = ? WHERE id = ?").bind(PER_DAY, linkId).run();
    const later = now + 60_000;
    expect(
      await d1Files(db, texts).wake("request-to-wake", linkId, "mark-wake", {
        now: later,
        day: MONDAY,
        perDay: PER_DAY,
        again: 30_000,
        stale: 60_000,
      }),
    ).toBe("limited");
    expect(await counted(linkId)).toEqual({ file_day: TUESDAY, files_today: PER_DAY });
  });
});

describe("everyone's uploads of a UTC day", () => {
  it("a claim stamped with the day before counts on the newer day, so the newer day's last place goes once", async () => {
    const { now, linkId } = await link();
    const files = d1Files(db, texts);
    for (const id of ["upload-late", "upload-today"]) {
      expect(
        await files.ask(
          { id, linkId, sealed: new Uint8Array(64).fill(1), expiresAt: now + 3_600_000, mark: `mark-${id}` },
          { now, day: TUESDAY, perDay: PER_DAY, maxWaiting: 1_000 },
        ),
      ).toBe("asked");
    }
    const today = Math.floor(now / 86_400_000);
    await db.prepare("UPDATE file_totals SET upload_day = ?, uploads = ?").bind(today, 2_999).run();
    try {
      const claim = (id: string, day: number) =>
        files.claim(
          id,
          linkId,
          { bytes: 1_000, mark: `claim-${id}`, now },
          { day, perDay: 3_000, maxStored: 80_000_000 },
        );
      expect(await claim("upload-late", today - 1)).toBe("claimed");
      expect(await db.prepare("SELECT upload_day, uploads FROM file_totals").first()).toEqual({
        upload_day: today,
        uploads: 3_000,
      });
      expect(await claim("upload-today", today)).toBe("spent");
    } finally {
      await db.prepare("UPDATE file_totals SET upload_day = 0, uploads = 0, stored = stored - 1000").run();
    }
  });
});
