/**
 * `get_document` on D1 and R2 (docs/connector.md › Files): offered only to a link with a text pack whose app registered for file
 * requests; a call writes the request sealed, wakes the phone with the request's id alone, waits while the device lists, opens and
 * uploads, and answers with the file as an embedded resource; a copy serves the same file within its hour without a push; every
 * way the file doesn't come is a result with its reason and what to do, never the ILIAS address, at once where waiting can't help.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FILES_HEADER } from "@studium-autopilot/connector/client";
import { CLAIM_MS, FILES_PER_DAY, LOOKS, WAIT_MS, WAITS_MS } from "../../../packages/connector/src/file/fileRules";
import { TEXT_SOURCES } from "../../../packages/connector/src/text/testing";
import type { D1Database } from "./d1Store";
import type { R2BucketLike } from "./r2Text";
import { appCall, json, mcpCall, testDatabase } from "./testing";
import { metered } from "./testingAttacks";
import { APNS, deviceAnswers, deviceFile, FCM, fileOf, fileServer, fileStudent, getDocument, listed, refreshed, registerDevice } from "./testingFiles";

const HOUR_MS = 3_600_000;
/** The document's ILIAS address, which no answer of get_document carries (Philip, 10.12.). */
const ILIAS_ADDRESS = /goto\.php|ovidius/;

let db: D1Database;
let texts: R2BucketLike;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, texts, dispose } = await testDatabase()));
afterAll(() => dispose());

const toolNames = async (world: ReturnType<typeof fileServer>, access: string) =>
  ((json(await mcpCall(world.server, access, { jsonrpc: "2.0", id: 1, method: "tools/list" })).result as { tools: { name: string }[] }).tools).map((tool) => tool.name);

describe("which links are offered get_document", () => {
  it("one with a text pack whose app registered, last; without the registration, the text tier as it was", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    const names = await toolNames(world, student.access);
    expect(names.at(-1)).toBe("get_document");
    expect(names.slice(-3, -1)).toEqual(["search_documents", "read_document"]);
    // The app's call without the announcement (a build without files) ends the registration: the tool goes.
    expect((await appCall(world.server, student.link, "GET", "/v1/link", { headers: { [FILES_HEADER]: "0" } })).status).toBe(200);
    expect(await toolNames(world, student.access)).toEqual(names.slice(0, -1));
  });

  it("not on a server without the R2 bucket, nor without a text pack", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    expect((await appCall(world.server, student.link, "DELETE", "/v1/text")).status).toBe(204);
    expect(await toolNames(world, student.access)).not.toContain("get_document");
  });
});

describe("a file from the phone", () => {
  it("wakes the phone with the request's id and who asks only, waits for its upload and answers with the file", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    const sent = deviceFile(60_000);
    world.during.act = async () => void (await deviceAnswers(world.server, student.link, { file: sent }));
    const askedAt = world.server.now();
    const { result, error } = await getDocument(world.server, student, { document: "9001", pages: "2-3" });
    expect(error).toBeNull();
    // The wake-up as the pusher got it, whole: no document, course or page.
    expect(world.pushes).toEqual([
      { target: { kind: "apns", token: "ab".repeat(32), sandbox: false }, id: expect.stringMatching(/^[A-Za-z0-9_-]{22}$/), assistant: { kind: "web", host: "claude.ai" }, expiresAt: askedAt + HOUR_MS },
    ]);
    expect(fileOf(result)).toEqual(sent.file);
    expect(result.content[1]).toMatchObject({ type: "resource", resource: { uri: "studium-autopilot://document/9001?pages=2-3", mimeType: "application/pdf" } });
    expect(result.structuredContent).toMatchObject({ document: "9001", title: TEXT_SOURCES[0]?.title, name: "Testfolien 3.pdf", type: "application/pdf", bytes: 60_000, range: "2-3" });
    expect(JSON.parse(result.content[0]?.text as string)).toEqual(result.structuredContent);
    // The first look found it: the device answered during the first pause.
    expect(world.sleeps).toEqual([500]);
  });

  it("the device opens what was asked: the document and its pages, nothing else", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    let seen: unknown = null;
    world.during.act = async () => void (seen ??= (await listed(world.server, student.link))[0]?.opened);
    await getDocument(world.server, student, { document: "9002", pages: "2" });
    expect(seen).toEqual({ kind: "ok", request: { document: "9002", pages: [2, 2] } });
  });

  it("takes the upload after the wait too: five minutes on, it lands, and the next call answers from its copy without a push", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    expect((await getDocument(world.server, student)).error?.reason).toBe("pending_tap");
    world.server.advance(5 * 60_000);
    const sent = deviceFile(40_000);
    expect((await deviceAnswers(world.server, student.link, { file: sent })).map((answer) => answer.status)).toEqual([200]);
    const { result, error } = await getDocument(world.server, student);
    expect([error, world.pushes.length]).toEqual([null, 1]);
    expect(fileOf(result)).toEqual(sent.file);
  });

  it("serves the same file again within its hour without a push, and asks again after it", async () => {
    const world = fileServer(db, texts);
    let student = await fileStudent(world.server);
    world.during.act = async () => void (await deviceAnswers(world.server, student.link));
    expect((await getDocument(world.server, student)).error).toBeNull();
    world.during.act = async () => undefined;
    world.server.advance(HOUR_MS - 60_000);
    student = await refreshed(world.server, student);
    const again = await getDocument(world.server, student);
    expect([again.error, world.pushes.length]).toEqual([null, 1]);
    world.server.advance(60_000);
    world.during.act = async () => void (await deviceAnswers(world.server, student.link));
    expect((await getDocument(world.server, student)).error).toBeNull();
    expect(world.pushes).toHaveLength(2);
  });

  it("an image goes as image content", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    const image = { about: { name: "Folie.png", type: "image/png" as const, bytes: 3, pages: null }, file: new Uint8Array([1, 2, 3]) };
    world.during.act = async () => void (await deviceAnswers(world.server, student.link, { file: image }));
    const { result } = await getDocument(world.server, student);
    expect(result.content[1]).toEqual({ type: "image", data: "AQID", mimeType: "image/png" });
  });
});

describe("when the file doesn't come", () => {
  it("the device's reason and what to do, without the document's ILIAS address", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    world.during.act = async () => void (await deviceAnswers(world.server, student.link, { reason: "not_downloaded" }));
    const { result, error } = await getDocument(world.server, student);
    expect(error).toMatchObject({ code: "not_available", reason: "not_downloaded", text_available: true });
    expect(error?.hint).toContain("read_document");
    expect(JSON.stringify(result)).not.toMatch(ILIAS_ADDRESS);
    // Asked again at once, the answer stands without a push; half a minute on, the phone is asked again.
    expect((await getDocument(world.server, student)).error?.reason).toBe("not_downloaded");
    expect(world.pushes).toHaveLength(1);
    world.server.advance(30_000);
    world.during.act = async () => void (await deviceAnswers(world.server, student.link));
    expect((await getDocument(world.server, student)).error).toBeNull();
    expect(world.pushes).toHaveLength(2);
  });

  it("the wait is WAIT_MS in LOOKS looks, pauses growing: a fixed budget of D1 queries whatever its length", () => {
    expect([WAITS_MS.length, WAITS_MS.reduce((sum, ms) => sum + ms, 0)]).toEqual([LOOKS, WAIT_MS]);
    expect(WAITS_MS.every((ms, i) => ms > 0 && ms >= (WAITS_MS[i - 1] ?? 0))).toBe(true);
  });

  it("no answer within the wait: every look, and the call's D1 queries pinned at the longest wait", async () => {
    const meter = metered(db);
    const world = fileServer(db, texts, { store: meter.db });
    const student = await fileStudent(world.server);
    const before = { queries: meter.asked.queries, statements: [...meter.statements.values()].reduce((sum, count) => sum + count.runs, 0) };
    const { result, error } = await getDocument(world.server, student);
    const statements = [...meter.statements.values()].reduce((sum, count) => sum + count.runs, 0) - before.statements;
    expect(error).toMatchObject({ code: "not_available", reason: "pending_tap" });
    expect(JSON.stringify(result)).not.toMatch(ILIAS_ADDRESS);
    expect([world.sleeps.length, world.sleeps.reduce((sum, ms) => sum + ms, 0)]).toEqual([LOOKS, WAIT_MS]);
    // Of D1's 50 a Worker invocation on Free, as D1 counts them (a batch is one); its statements counted one by one, 25.
    expect([meter.asked.queries - before.queries, statements]).toEqual([23, 25]);
    // The request stays for the device, which sends it when it opens; the next call serves it.
    expect(await listed(world.server, student.link)).toHaveLength(1);
    await deviceAnswers(world.server, student.link);
    expect((await getDocument(world.server, student)).error).toBeNull();
  });

  it("the file at the last look, the longest way to an answer: the call's D1 queries pinned, the device's own calls apart", async () => {
    const meter = metered(db);
    const world = fileServer(db, texts, { store: meter.db });
    const student = await fileStudent(world.server);
    let device = 0;
    world.during.act = async () => {
      if (world.sleeps.length !== LOOKS) return;
      const at = meter.asked.queries;
      await deviceAnswers(world.server, student.link);
      device = meter.asked.queries - at;
    };
    const before = meter.asked.queries;
    const { error } = await getDocument(world.server, student);
    expect([error, world.sleeps.length, device > 0]).toEqual([null, LOOKS, true]);
    expect(meter.asked.queries - before - device).toBe(23);
  });

  it("a phone that can't be woken (no address, no credentials, push failed) answers at once, the request kept", async () => {
    for (const [label, setup] of [
      ["no address", { target: "none" as const, pusher: undefined }],
      ["no credentials", { target: undefined, pusher: null }],
      ["failed", { target: undefined, pusher: { push: async () => "failed" as const } }],
    ] as const) {
      const world = fileServer(db, texts, setup.pusher !== undefined ? { pusher: setup.pusher } : {});
      const student = await fileStudent(world.server, setup.target);
      const { result, error } = await getDocument(world.server, student);
      expect([error?.reason, world.sleeps.length], label).toEqual(["device_unreachable", 0]);
      expect(JSON.stringify(result), label).not.toMatch(ILIAS_ADDRESS);
      expect(await listed(world.server, student.link), label).toHaveLength(1);
    }
  });

  it("a push that didn't go out isn't waited for: asked again at once, the call answers at once; half a minute on, the phone is tried again (APNs and FCM)", async () => {
    for (const [target, answer] of [
      [APNS, "off"],
      [FCM, "failed"],
    ] as const) {
      const world = fileServer(db, texts);
      world.push.answer = answer;
      const student = await fileStudent(world.server, target);
      for (const call of [1, 2]) {
        const { error } = await getDocument(world.server, student);
        expect([error?.reason, world.sleeps.length, world.pushes.length], `${target.kind} call ${call}`).toEqual(["device_unreachable", 0, 1]);
      }
      world.server.advance(30_000);
      expect((await getDocument(world.server, student)).error?.reason).toBe("device_unreachable");
      expect([world.pushes.length, world.sleeps.length]).toEqual([2, 0]);
      // Once a push went out, a call within the next half minute shares its wait without pushing again.
      world.server.advance(30_000);
      world.push.answer = "sent";
      expect((await getDocument(world.server, student)).error?.reason).toBe("pending_tap");
      expect([world.pushes.length, world.sleeps.length]).toEqual([3, 19]);
      expect((await getDocument(world.server, student)).error?.reason).toBe("pending_tap");
      expect([world.pushes.length, world.sleeps.length]).toEqual([3, 38]);
    }
  });

  it("calls while pushes fail count against the link's day once a half minute, not once a call", async () => {
    const world = fileServer(db, texts);
    world.push.answer = "off";
    const student = await fileStudent(world.server);
    const filesToday = async () => (await db.prepare("SELECT files_today FROM links WHERE id = ?").bind(student.link.id).first())?.files_today;
    for (let call = 0; call <= FILES_PER_DAY; call++) expect((await getDocument(world.server, student)).error?.reason, `call ${call}`).toBe("device_unreachable");
    expect([world.pushes.length, await filesToday()]).toEqual([1, 1]);
    // The day isn't spent: another document is still asked for, once the push service works again.
    world.push.answer = "sent";
    expect((await getDocument(world.server, student, { document: "9002" })).error?.reason).toBe("pending_tap");
    expect([world.pushes.length, await filesToday()]).toEqual([2, 2]);
  });

  it("a call that started while the push of the wake it shares was on the way stops waiting once that push didn't go out", async () => {
    let pushing = () => undefined as void;
    const started = new Promise<void>((resolve) => (pushing = resolve));
    let fail = () => undefined as void;
    const failed = new Promise<void>((resolve) => (fail = resolve));
    const world = fileServer(db, texts, { pusher: { push: async () => (pushing(), await failed, "failed") } });
    const student = await fileStudent(world.server);
    const first = getDocument(world.server, student);
    await started;
    // The second call shares the first's wake; while it waits, the first's push fails.
    world.during.act = async () => fail();
    const second = await getDocument(world.server, student);
    expect([second.error?.reason, (await first).error?.reason]).toEqual(["device_unreachable", "device_unreachable"]);
    expect(world.sleeps.length).toBeLessThan(19);
  });

  it("a locked phone says so: device_locked, the text offered meanwhile", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    world.during.act = async () => void (await deviceAnswers(world.server, student.link, { reason: "device_locked" }));
    const { error } = await getDocument(world.server, student);
    expect(error).toMatchObject({ code: "not_available", reason: "device_locked", text_available: true });
    expect(error?.hint).toContain("unlock");
  });

  it("a call sharing a dead claim of a phone nobody can push stops once another call takes the claim back, never pending_tap", async () => {
    // B's wake runs only after A's whole call: B read the claim before A took it back, as two calls at once can.
    let hold: (() => Promise<void>) | null = null;
    const wakes = /SET state = 'waiting', reason = NULL/;
    const meter = metered(db);
    const store: D1Database = {
      prepare: meter.db.prepare,
      batch: async (batch) => {
        const first = hold;
        if (first !== null && batch.some((one) => wakes.test((one as { sql?: string }).sql ?? ""))) {
          hold = null;
          await first();
        }
        return meter.db.batch(batch);
      },
    };
    const world = fileServer(db, texts, { pusher: null, store });
    const student = await fileStudent(world.server);
    expect((await getDocument(world.server, student)).error?.reason).toBe("device_unreachable");
    // Its upload claimed and died: a claim with its bytes counted, older than CLAIM_MS.
    const [entry] = await listed(world.server, student.link);
    await db.prepare("UPDATE file_requests SET state = 'claimed', bytes = 1000, answered_at = ?, mark = 'died' WHERE id = ?").bind(world.server.now(), entry?.id).run();
    await db.prepare("UPDATE file_totals SET stored = stored + 1000").run();
    world.server.advance(CLAIM_MS + 1_000);
    const seen: { first: Awaited<ReturnType<typeof getDocument>> | null } = { first: null };
    hold = async () => void (seen.first = await getDocument(world.server, student));
    const second = await getDocument(world.server, student);
    expect([seen.first?.error?.reason, second.error?.reason]).toEqual(["device_unreachable", "device_unreachable"]);
    expect(world.sleeps.length).toBeLessThan(LOOKS);
  });

  it("the Windows app: no push and no wait, the request kept until it comes to the front", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server, "desktop");
    const { error } = await getDocument(world.server, student);
    expect([error?.code, error?.reason, world.pushes.length, world.sleeps.length]).toEqual(["not_available", "device_unreachable", 0, 0]);
    expect(error?.message).toContain("computer");
    await deviceAnswers(world.server, student.link);
    expect((await getDocument(world.server, student)).error).toBeNull();
  });

  it("a connection the student hasn't confirmed asks nothing of the phone and writes nothing", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server, undefined, true);
    const { error } = await getDocument(world.server, student);
    expect([error?.reason, world.pushes.length]).toEqual(["unconfirmed", 0]);
    expect(await listed(world.server, student.link)).toEqual([]);
  });

  it("an address the push service calls gone is forgotten: the link waits for a new one", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    world.push.answer = "gone";
    expect((await getDocument(world.server, student)).error?.reason).toBe("device_unreachable");
    expect(await db.prepare("SELECT file_kind, file_push FROM links WHERE id = ?").bind(student.link.id).first()).toEqual({ file_kind: "apns", file_push: null });
    world.push.answer = "sent";
    expect((await registerDevice(world.server, student.link)).status).toBe(429);
    world.server.advance(HOUR_MS);
    const later = await refreshed(world.server, student);
    expect((await registerDevice(world.server, later.link)).status).toBe(204);
  });

  it("FILES_PER_DAY asks a Berlin day for a link, each a request or a wake half a minute after the last; then rate_limited until midnight", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server, "desktop");
    for (let call = 1; call <= FILES_PER_DAY; call++) {
      expect((await getDocument(world.server, student)).error?.reason, `call ${call}`).toBe("device_unreachable");
      // A call within half a minute of the last wakes nothing and counts nothing.
      expect((await getDocument(world.server, student)).error?.reason, `call ${call} again`).toBe("device_unreachable");
      world.server.advance(30_000);
    }
    const refused = await getDocument(world.server, student);
    expect(refused.error).toMatchObject({ code: "rate_limited", reason: "limited", retry_after: expect.any(Number) });
    expect(await db.prepare("SELECT files_today FROM links WHERE id = ?").bind(student.link.id).first()).toEqual({ files_today: FILES_PER_DAY });
    // The device answers what waits, and the copy serves although the day is spent.
    await deviceAnswers(world.server, student.link);
    expect((await getDocument(world.server, student)).error).toBeNull();
  });

  it("refuses an unknown document, a bad range and a page past the end before any device is asked", async () => {
    const world = fileServer(db, texts);
    const student = await fileStudent(world.server);
    for (const args of [{ document: "4711" }, { document: "9001", pages: "7-5" }, { document: "9001", pages: "zwei" }, { document: "9001", pages: "3-9" }]) {
      expect((await getDocument(world.server, student, args)).error?.code, JSON.stringify(args)).toBe("invalid_argument");
    }
    expect([world.pushes.length, (await listed(world.server, student.link)).length]).toEqual([0, 0]);
  });
});
