/**
 * The inbox on D1 (`d1Inbox.ts`), through the real routes: what `send_flashcards` writes, when the app is shown a deck, and that
 * every rule holds in the statement that writes, for requests at once too. A deck of a connection the student hasn't confirmed is
 * never served; Trennen, Alle trennen und löschen, a revoked grant and the janitor take it away; a dump holds no card text.
 * Requests at once: `inboxRaces.test.ts`.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { HttpResponse } from "@studium-autopilot/connector";
import { openDeck } from "@studium-autopilot/connector/client";
import { d1Inbox } from "./d1Inbox";
import { d1Store, type D1Database } from "./d1Store";
import { metered } from "./testingAttacks";
import {
  appCall,
  connectedStudent,
  decksShown,
  dumpOf,
  form,
  json,
  platform,
  request,
  secondConnection,
  sendDeck,
  testDatabase,
  testServer,
  type TestLink,
  type TestServer,
  type TestStudent,
} from "./testing";
import production from "./worker";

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

const DAY_MS = 86_400_000;
const VOCABULARY = "# Kapitel 1\nHaus :: house\nBaum ::: tree\n\nDer {{c1::Hund}} bellt.\n";

type Student = TestStudent;
const student = (fresh = false) => connectedStudent(server, fresh);
const another = (one: Student, acknowledge = true) => secondConnection(server, one, acknowledge);
const send = (who: Student, args: Record<string, unknown>) => sendDeck(server, who, args);
const decksListed = (link: TestLink) => decksShown(server, link);
const inboxRows = async () => ((await raw.prepare("SELECT COUNT(*) AS n FROM inbox").first()) as { n: number }).n;

async function rowsWritten<T>(send: () => Promise<T>): Promise<{ rows: number; result: T }> {
  const before = meter.totals.written;
  const result = await send();
  return { rows: meter.totals.written - before, result };
}

describe("a deck sent", () => {
  it("is listed once the connection is acknowledged, and opens with K into the notes the agent was told", async () => {
    const one = await student();
    const sent = await send(one, { title: "Testvokabeln", module: "b110", cards: VOCABULARY });
    expect(sent.value).toMatchObject({ status: "queued", deck: { notes: 3, cards: 4, chapters: 1 } });
    const [listed] = await decksListed(one.link);
    expect(listed).toEqual({ id: expect.any(String), connection: one.grant, sent: server.now(), expires: server.now() + 14 * DAY_MS });
    const got = await appCall(server, one.link, "GET", `/v1/deck/${listed!.id}`);
    expect(got.status).toBe(200);
    const body = json(got) as { sealed: string };
    const opened = await openDeck(platform, one.link.key, one.link.id, listed!.id, new Uint8Array(Buffer.from(body.sealed, "base64url")));
    expect(opened.kind === "ok" && opened.deck).toMatchObject({ title: "Testvokabeln", module: "B110", notes: [["basic", "Haus", "house", 0], ["reversed", "Baum", "tree", 0], ["cloze", "Der {{c1::Hund}} bellt.", "", 0]] });
    // Upload and heartbeat answers name it too.
    server.advance(61_000);
    expect(json(await appCall(server, one.link, "POST", "/v1/snapshot/checked")).decks).toEqual([listed]);
  });

  it("of a new connection isn't served until the student acknowledges it", async () => {
    const one = await student(true);
    expect((await send(one, { title: "Testvokabeln", cards: VOCABULARY })).value?.status).toBe("queued");
    const id = ((await raw.prepare("SELECT id FROM inbox WHERE link_id = ?").bind(one.link.id).first()) as { id: string }).id;
    expect(await decksListed(one.link)).toEqual([]);
    expect((await appCall(server, one.link, "GET", `/v1/deck/${id}`)).status).toBe(404);
    expect((await appCall(server, one.link, "POST", `/v1/link/grant/${one.grant}/acknowledge`)).status).toBe(204);
    expect((await decksListed(one.link)).map((deck) => deck.id)).toEqual([id]);
    expect((await appCall(server, one.link, "GET", `/v1/deck/${id}`)).status).toBe(200);
  });

  it("writes 4 rows; the same notes again write 0 and answer unchanged; a replacement writes 2", async () => {
    const one = await student();
    const first = await rowsWritten(() => send(one, { title: "Testvokabeln", cards: VOCABULARY }));
    expect([first.result.value?.status, first.rows]).toEqual(["queued", 4]);
    const again = await rowsWritten(() => send(one, { title: "Testvokabeln", cards: VOCABULARY, replace: true }));
    expect([again.result.value?.status, again.rows]).toEqual(["unchanged", 0]);
    const replaced = await rowsWritten(() => send(one, { title: "Testvokabeln", cards: `${VOCABULARY}\nTisch :: table\n`, replace: true }));
    expect([replaced.result.value?.status, replaced.rows]).toEqual(["replaced", 2]);
  });

  it("with a lost line is refused and nothing is written", async () => {
    const one = await student();
    const refused = await rowsWritten(() => send(one, { title: "Testvokabeln", cards: "Haus :: house\n\nnur ein Satz\n" }));
    expect([refused.result.error?.code, refused.rows]).toEqual(["invalid_argument", 0]);
    expect(await decksListed(one.link)).toEqual([]);
  });

  it("can be replaced only by the connection that sent it; another gets deck_waiting without its title", async () => {
    const one = await student();
    const two = await another(one);
    expect((await send(one, { title: "Geheimer Titel", cards: VOCABULARY })).value?.status).toBe("queued");
    const [waiting] = await decksListed(one.link);
    for (const replace of [false, true]) {
      const refused = await rowsWritten(() => send(two, { title: "Andere", cards: "Tisch :: table", replace }));
      expect([refused.result.error?.code, refused.rows]).toEqual(["deck_waiting", 0]);
      expect(refused.result.text).not.toContain("Geheimer");
    }
    const own = await send(one, { title: "Andere", cards: "Tisch :: table" });
    expect(own.error?.code).toBe("deck_waiting");
    expect(own.text).toContain("Geheimer Titel");
    expect(await decksListed(one.link)).toEqual([waiting]);
  });

  it("goes once the app took or discarded it: DELETE 204, then 404, and a new deck may come", async () => {
    const one = await student();
    await send(one, { title: "Testvokabeln", cards: VOCABULARY });
    const [listed] = await decksListed(one.link);
    const removed = await rowsWritten(() => appCall(server, one.link, "DELETE", `/v1/deck/${listed!.id}`));
    expect([removed.result.status, removed.rows]).toEqual([204, 1]);
    expect((await appCall(server, one.link, "DELETE", `/v1/deck/${listed!.id}`)).status).toBe(404);
    expect((await appCall(server, one.link, "GET", `/v1/deck/${listed!.id}`)).status).toBe(404);
    expect((await send(one, { title: "Neu", cards: "Tisch :: table" })).value?.status).toBe("queued");
  });

  it("is never served to another link, whose credential finds nothing under its id", async () => {
    const one = await student();
    const other = await student();
    await send(one, { title: "Testvokabeln", cards: VOCABULARY });
    const [listed] = await decksListed(one.link);
    expect((await appCall(server, other.link, "GET", `/v1/deck/${listed!.id}`)).status).toBe(404);
    expect((await appCall(server, other.link, "DELETE", `/v1/deck/${listed!.id}`)).status).toBe(404);
    expect(await decksListed(other.link)).toEqual([]);
    expect(await decksListed(one.link)).toEqual([listed]);
  });
});

describe("deleting", () => {
  it("Trennen deletes the waiting deck with its connection, and writes 2 rows", async () => {
    const one = await student();
    await send(one, { title: "Testvokabeln", cards: VOCABULARY });
    const [listed] = await decksListed(one.link);
    const before = await inboxRows();
    const ended = await rowsWritten(() => appCall(server, one.link, "DELETE", `/v1/link/grant/${one.grant}`));
    expect([ended.result.status, ended.rows]).toEqual([204, 2]);
    expect(await inboxRows()).toBe(before - 1);
    expect((await appCall(server, one.link, "GET", `/v1/deck/${listed!.id}`)).status).toBe(404);
  });

  it("Alle trennen und löschen deletes it with the link, and writes 5 rows", async () => {
    const one = await student();
    await send(one, { title: "Testvokabeln", cards: VOCABULARY });
    server.advance(30_000);
    await appCall(server, one.link, "POST", "/v1/link/code", { body: JSON.stringify({ key: Buffer.from(one.link.key).toString("base64url") }) });
    const before = await inboxRows();
    const deleted = await rowsWritten(() => appCall(server, one.link, "DELETE", "/v1/link"));
    expect([deleted.result.status, deleted.rows]).toEqual([204, 5]);
    expect(await inboxRows()).toBe(before - 1);
  });

  it("a revoked acknowledged grant takes its deck; a revoked new one leaves it unseen until its tombstone is acknowledged", async () => {
    const revoke = (token: string): Promise<HttpResponse> =>
      server.connector.fetch(request({ method: "POST", path: "/revoke", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form({ token }) }));
    const seen = await student();
    await send(seen, { title: "Testvokabeln", cards: VOCABULARY });
    expect((await revoke(seen.refresh)).status).toBe(200);
    expect(await raw.prepare("SELECT COUNT(*) AS n FROM inbox WHERE link_id = ?").bind(seen.link.id).first()).toEqual({ n: 0 });

    const fresh = await student(true);
    await send(fresh, { title: "Testvokabeln", cards: VOCABULARY });
    expect((await revoke(fresh.refresh)).status).toBe(200);
    expect(await decksListed(fresh.link)).toEqual([]);
    expect(await raw.prepare("SELECT COUNT(*) AS n FROM inbox WHERE link_id = ?").bind(fresh.link.id).first()).toEqual({ n: 1 });
    expect((await appCall(server, fresh.link, "POST", `/v1/link/grant/${fresh.grant}/acknowledge`)).status).toBe(204);
    expect(await raw.prepare("SELECT COUNT(*) AS n FROM inbox WHERE link_id = ?").bind(fresh.link.id).first()).toEqual({ n: 0 });
  });

  it("the daily janitor deletes a deck 14 days after it was sent", async () => {
    const one = await student();
    await send(one, { title: "Testvokabeln", cards: VOCABULARY });
    server.advance(14 * DAY_MS - 1);
    expect(await decksListed(one.link)).toHaveLength(1);
    server.advance(1);
    expect(await decksListed(one.link)).toEqual([]);
    expect((await server.connector.sweep()).decks).toBeGreaterThanOrEqual(1);
    expect(await raw.prepare("SELECT COUNT(*) AS n FROM inbox WHERE link_id = ?").bind(one.link.id).first()).toEqual({ n: 0 });
  });
});

describe("the statement that writes", () => {
  // The store, asked directly as a request would that read the state before another wrote: each rule holds on its own.
  const deck = (who: Student, id: string, now: number) => ({
    id,
    linkId: who.link.id,
    grantId: who.grant,
    sentAt: now,
    expiresAt: now + 14 * DAY_MS,
    sealed: new Uint8Array(64).fill(1),
    digest: new Uint8Array(32).fill(2),
    title: new Uint8Array(40).fill(3),
  });
  const rules = (replaces: string | null, now: number) => ({ replaces, now, day: "2026-11-16", perDay: 20 });

  it("refuses the day's 21st send, a new deck and a replacement alike", async () => {
    const inbox = d1Inbox(raw);
    const one = await student();
    const now = server.now();
    await raw.prepare("UPDATE links SET deck_day = '2026-11-16', decks_today = 20 WHERE id = ?").bind(one.link.id).run();
    expect(await inbox.put(deck(one, "deck-new", now), rules(null, now))).toBe(false);
    await raw.prepare("UPDATE links SET decks_today = 19 WHERE id = ?").bind(one.link.id).run();
    expect(await inbox.put(deck(one, "deck-20th", now), rules(null, now))).toBe(true);
    expect(await inbox.put(deck(one, "deck-21st", now), rules("deck-20th", now))).toBe(false);
    expect(await raw.prepare("SELECT id FROM inbox WHERE link_id = ?").bind(one.link.id).first()).toEqual({ id: "deck-20th" });
  });

  it("never moves the day's count back: a send or replacement stamped before midnight that commits after one of the new day is refused", async () => {
    const inbox = d1Inbox(raw);
    const one = await student();
    const now = server.now();
    const counted = () => raw.prepare("SELECT deck_day, decks_today FROM links WHERE id = ?").bind(one.link.id).first();
    expect(await inbox.put(deck(one, "deck-tuesday", now), { ...rules(null, now), day: "2026-11-17" })).toBe(true);
    await inbox.remove("deck-tuesday", one.link.id);
    expect(await inbox.put(deck(one, "deck-monday", now), rules(null, now))).toBe(false);
    expect(await inbox.put(deck(one, "deck-wednesday", now), { ...rules(null, now), day: "2026-11-17" })).toBe(true);
    expect(await inbox.put(deck(one, "deck-monday", now), rules("deck-wednesday", now))).toBe(false);
    expect(await counted()).toEqual({ deck_day: "2026-11-17", decks_today: 2 });
    expect(await raw.prepare("SELECT id FROM inbox WHERE link_id = ?").bind(one.link.id).first()).toEqual({ id: "deck-wednesday" });
  });

  it("lets only the sending grant replace a deck, only the one it compared, and no grant that ended", async () => {
    const inbox = d1Inbox(raw);
    const one = await student();
    const two = await another(one);
    const now = server.now();
    expect(await inbox.put(deck(one, "deck-a", now), rules(null, now))).toBe(true);
    expect(await inbox.put(deck(two, "deck-b", now), rules("deck-a", now))).toBe(false);
    expect(await inbox.put(deck(two, "deck-b", now), rules(null, now))).toBe(false);
    expect(await inbox.put(deck(one, "deck-c", now), rules("deck-x", now))).toBe(false);
    await raw.prepare("UPDATE grants SET ended_at = ? WHERE id = ?").bind(now, one.grant).run();
    expect(await inbox.put(deck(one, "deck-c", now), rules("deck-a", now))).toBe(false);
    await raw.prepare("UPDATE grants SET ended_at = NULL WHERE id = ?").bind(one.grant).run();
    expect(await inbox.put(deck(one, "deck-c", now), rules("deck-a", now))).toBe(true);
    expect(await raw.prepare("SELECT id, grant_id FROM inbox WHERE link_id = ?").bind(one.link.id).first()).toEqual({ id: "deck-c", grant_id: one.grant });
  });

  it("puts a deck in the place of one that ran out, whoever sent that", async () => {
    const inbox = d1Inbox(raw);
    const one = await student();
    const two = await another(one);
    const now = server.now();
    expect(await inbox.put(deck(one, "deck-old", now - 15 * DAY_MS), rules(null, now - 15 * DAY_MS))).toBe(true);
    expect(await inbox.put(deck(two, "deck-new", now), rules(null, now))).toBe(true);
    expect(await raw.prepare("SELECT id, grant_id FROM inbox WHERE link_id = ?").bind(one.link.id).first()).toEqual({ id: "deck-new", grant_id: two.grant });
  });
});

describe("the Worker's cap on a request's body", () => {
  // send_flashcards brings the largest bodies (16,000 bytes of text, up to three times that as JSON escapes), so every route that
  // takes a body is refused past 64 KB before a byte is parsed: counting 1 MB as JSON took 4–15 ms of the 10 ms CPU limit.
  it("refuses 1 MB on every route that takes a body, read no further than the cap, whether its length is sent or not", async () => {
    const env = { DB: raw, PEPPER: Buffer.from(new Uint8Array(32).fill(7)).toString("base64url") };
    const routes = ["POST /mcp", "POST /open/mcp", "POST /token", "POST /register", "POST /revoke", "POST /authorize", "POST /v1/link", "POST /v1/link/code", "PUT /v1/snapshot", "POST /v1/snapshot/checked"];
    const megabyte = new Uint8Array(1_000_000).fill(0x7b);
    const times: string[] = [];
    for (const route of routes) {
      const [method, path] = route.split(" ") as [string, string];
      for (const sized of [false, true]) {
        let pulled = 0;
        // A stream that counts what the Worker pulls from it: past the cap it must stop.
        const body = new ReadableStream<Uint8Array>({
          pull(controller) {
            if (pulled >= megabyte.length) return controller.close();
            controller.enqueue(megabyte.subarray(pulled, pulled + 16_384));
            pulled += 16_384;
          },
        });
        const headers: Record<string, string> = { "content-type": "application/json", authorization: "Bearer dev", ...(sized ? { "content-length": String(megabyte.length) } : {}) };
        const started = performance.now();
        const answer = await production.fetch(new Request(`http://localhost:8787${path}`, { method, headers, body, duplex: "half" } as RequestInit), env);
        const ms = performance.now() - started;
        times.push(`${route}${sized ? " (length sent)" : ""}: ${answer.status} in ${ms.toFixed(1)} ms, ${pulled} bytes read`);
        expect(answer.status, route).toBe(413);
        expect(pulled, route).toBeLessThanOrEqual(65_536 + 3 * 16_384);
      }
    }
    console.log(times.join("\n"));
  });
});

describe("a dump of D1", () => {
  it("holds no card text, title or chapter of a deck: only the sealed blob, the digest and the sealed title", async () => {
    const one = await student();
    await send(one, { title: "TITEL-MARKER-Qz", module: "B110", cards: "VORDERSEITE-MARKER :: RUECKSEITE-MARKER\n# KAPITEL-MARKER\nx :: y" });
    const row = (await raw.prepare("SELECT deck, digest, sealed_title FROM inbox WHERE link_id = ?").bind(one.link.id).first()) as Record<string, string>;
    // The digest is HMAC-SHA256; the title, 15 bytes, sealed with a version byte, IV and tag.
    expect(Object.values(row).map((value) => Buffer.from(value, "base64").length)).toEqual([expect.any(Number), 32, 1 + 12 + 15 + 16]);
    const dump = await dumpOf(raw, ["inbox", "links"]);
    for (const marker of ["TITEL-MARKER", "VORDERSEITE-MARKER", "RUECKSEITE-MARKER", "KAPITEL-MARKER"]) expect(dump).not.toContain(marker);
  });
});
