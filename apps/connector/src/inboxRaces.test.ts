/**
 * The inbox's limits under requests at once (`d1Inbox.ts`): each holds in the statement that writes, not only in the state a
 * request read first. Miniflare seldom interleaves sends at the worst moment on its own, so two tests force it: both sends read
 * the day's 19th send as the last, and the app takes the first one's deck before the second writes; and a send whose write
 * another connection's deck refused, that deck taken by the app before the re-read, which goes in on its second try (it used
 * to answer that the student ended the connection).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { berlinToday } from "@studium-autopilot/core";
import { d1Store, type D1Database, type D1Statement } from "./d1Store";
import { metered } from "./testingAttacks";
import { appCall, connectedStudent, decksShown, secondConnection, sendDeck, testDatabase, testServer, type TestServer } from "./testing";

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

const sentToday = async (linkId: string) => (await raw.prepare("SELECT decks_today FROM links WHERE id = ?").bind(linkId).first()) as { decks_today: number };

/**
 * D1 as two sends meet it at the worst moment: each reads the inbox's state and waits until the other has read it too; the first
 * to write writes, `between` runs (the app takes that deck), and only then does the second write.
 */
function interleaved(db: D1Database, between: () => Promise<void>): D1Database {
  let reads = 0;
  let bothRead!: () => void;
  const read = new Promise<void>((resolve) => (bothRead = () => resolve()));
  let writes = 0;
  let firstWrote!: () => void;
  const wrote = new Promise<void>((resolve) => (firstWrote = () => resolve()));
  type Gated = D1Statement & { inner: D1Statement; sql: string };
  const gate = (inner: D1Statement, sql: string): Gated => ({
    inner,
    sql,
    bind: (...values) => gate(inner.bind(...values), sql),
    first: (async () => {
      const row = await inner.first();
      if (sql.includes("AS sent_today") && ++reads <= 2) {
        if (reads === 2) bothRead();
        await read;
      }
      return row;
    }) as D1Statement["first"],
    all: (() => inner.all()) as D1Statement["all"],
    run: () => inner.run(),
  });
  return {
    prepare: (sql) => gate(db.prepare(sql), sql),
    batch: async (statements) => {
      const gated = statements as Gated[];
      const inner = gated.map((one) => one.inner);
      if (!gated.some((one) => one.sql.includes("INSERT INTO inbox"))) return db.batch(inner);
      const turn = ++writes;
      if (turn === 2) await wrote;
      const results = await db.batch(inner);
      if (turn === 1) {
        await between();
        firstWrote();
      }
      return results;
    },
  };
}

/** D1 as one send meets it: `read` runs right after its first read of the inbox's state, `wrote` right after its first write. */
function between(db: D1Database, hooks: { read: () => Promise<void>; wrote: () => Promise<void> }): D1Database {
  let reads = 0;
  let writes = 0;
  type Gated = D1Statement & { inner: D1Statement; sql: string };
  const gate = (inner: D1Statement, sql: string): Gated => ({
    inner,
    sql,
    bind: (...values) => gate(inner.bind(...values), sql),
    first: (async () => {
      const row = await inner.first();
      if (sql.includes("AS sent_today") && ++reads === 1) await hooks.read();
      return row;
    }) as D1Statement["first"],
    all: (() => inner.all()) as D1Statement["all"],
    run: () => inner.run(),
  });
  return {
    prepare: (sql) => gate(db.prepare(sql), sql),
    batch: async (statements) => {
      const gated = statements as Gated[];
      const results = await db.batch(gated.map((one) => one.inner));
      if (gated.some((one) => one.sql.includes("INSERT INTO inbox")) && ++writes === 1) await hooks.wrote();
      return results;
    },
  };
}

describe("a write refused by a change in between", () => {
  it("goes in on the second try when another connection's deck came after the read and the app took it before the re-read", async () => {
    const one = await connectedStudent(server);
    const two = await secondConnection(server, one);
    const steps: string[] = [];
    const racing = testServer(raw, server.now(), {
      store: d1Store(
        between(raw, {
          read: async () => void steps.push(`one: ${(await sendDeck(server, one, { title: "Erstes", cards: "Haus :: house" })).value?.status}`),
          wrote: async () => {
            for (const deck of await decksShown(server, one.link)) steps.push(`taken: ${(await appCall(server, one.link, "DELETE", `/v1/deck/${deck.id}`)).status}`);
          },
        }),
      ),
    });
    const answer = await sendDeck(racing, two, { title: "Zweites", cards: "Tisch :: table" });
    // Before, the re-read found no reason and answered that the student ended the connection.
    expect([...steps, `two: ${answer.value?.status ?? answer.error?.code}`]).toEqual(["one: queued", "taken: 204", "two: queued"]);
    expect((await decksShown(server, one.link)).map((deck) => deck.connection)).toEqual([two.grant]);
  });
});

describe("limits under concurrency", () => {
  it("two sends that both read the day's 19th send as the last get one deck in, though the app took the first before the second wrote", async () => {
    const one = await connectedStudent(server);
    const two = await secondConnection(server, one);
    await raw.prepare("UPDATE links SET deck_day = ?, decks_today = 19 WHERE id = ?").bind(berlinToday({ now: () => server.now() }), one.link.id).run();
    const taken: number[] = [];
    const racing = testServer(raw, server.now(), {
      store: d1Store(
        interleaved(raw, async () => {
          for (const deck of await decksShown(server, one.link)) taken.push((await appCall(server, one.link, "DELETE", `/v1/deck/${deck.id}`)).status);
        }),
      ),
    });
    const answers = await Promise.all([one, two].map((who, i) => sendDeck(racing, who, { title: "Deck", cards: `Wort ${i} :: word` })));
    expect(taken).toEqual([204]);
    expect(answers.map((answer) => answer.value?.status ?? answer.error?.code).sort()).toEqual(["queued", "rate_limited"]);
    expect(await sentToday(one.link.id)).toEqual({ decks_today: 20 });
    expect(await decksShown(server, one.link)).toEqual([]);
  });

  it("50 sends at once of different decks queue one; 50 replacements past the day's 19th send write one", async () => {
    const one = await connectedStudent(server);
    const before = meter.totals.written;
    const first = await Promise.all(Array.from({ length: 50 }, (_, i) => sendDeck(server, one, { title: "Deck", cards: `Wort ${i} :: word` })));
    expect(first.filter((answer) => answer.value?.status === "queued")).toHaveLength(1);
    expect(first.filter((answer) => answer.error?.code === "deck_waiting")).toHaveLength(49);
    expect(meter.totals.written - before).toBe(4);

    await raw.prepare("UPDATE links SET decks_today = 19 WHERE id = ?").bind(one.link.id).run();
    const replaced = await Promise.all(Array.from({ length: 50 }, (_, i) => sendDeck(server, one, { title: "Deck", cards: `Andere ${i} :: other`, replace: true })));
    expect(replaced.filter((answer) => answer.value?.status === "replaced")).toHaveLength(1);
    expect(await sentToday(one.link.id)).toEqual({ decks_today: 20 });
    const next = await sendDeck(server, one, { title: "Deck", cards: "Noch eins :: one more", replace: true });
    expect(next.error?.code).toBe("rate_limited");
  });
});
