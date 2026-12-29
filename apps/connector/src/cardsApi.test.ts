/** Rule 10: the card pack on D1 + R2: only from an app that announced it, sealed under K, one count of R2's writes, gone with its link. */
import { sealSnapshot } from "@studium-autopilot/connector";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  CARD_QUEUE,
  CARDS_HEADER,
  DECK_DELETES_HEADER,
  openPlanChange,
  PAGES_HEADER,
} from "@studium-autopilot/connector/client";
import { cardPackBytes } from "../../../packages/connector/src/cards/testing";
import { d1Store, type D1Database } from "./d1Store";
import { packKey, type R2BucketLike } from "./r2Packs";
import {
  appCall,
  demoSnapshot,
  dumpOf,
  inflatedIn,
  json,
  mcpCall,
  platform,
  request,
  testDatabase,
  testServer,
  toolCall,
  type TestLink,
  type TestServer,
  type TestStudent,
} from "./testing";
import { withPageRows } from "../../../packages/connector/src/boards/testing";
import { metered } from "./testingAttacks";
import { planShown, planStudent, tick, writePlan } from "./testingPlan";

const DAY_MS = 86_400_000;
let db: D1Database;
let texts: R2BucketLike;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, texts, dispose } = await testDatabase()));
afterAll(() => dispose());
let server: TestServer;
beforeEach(() => {
  server = testServer(db, undefined, { store: d1Store(db, texts) });
});

/** `who` with an app at consent 8: it announces the cards on every call. */
const withCards = (who: TestStudent): TestStudent => ({
  ...who,
  link: { ...who.link, app: { ...who.link.app, [DECK_DELETES_HEADER]: "1", [CARDS_HEADER]: "1" } },
});
const put = async (link: TestLink, on = server) =>
  appCall(on, link, "PUT", "/v1/cards", { passed: await cardPackBytes(undefined, { linkId: link.id, key: link.key }) });
const tools = async (who: TestStudent) =>
  (
    json(await mcpCall(server, who.access, { jsonrpc: "2.0", id: 1, method: "tools/list" })).result as {
      tools: { name: string }[];
    }
  ).tools.map((tool) => tool.name);
const call = async (who: TestStudent, name: string, args: Record<string, unknown>) => {
  const result = json(await toolCall(server, who.access, name, args)).result as {
    content: { text: string }[];
    structuredContent?: Record<string, unknown>;
  };
  return result.structuredContent ?? (JSON.parse(result.content[0]!.text) as Record<string, unknown>);
};
const object = async (link: TestLink) => {
  const found = await texts.get(packKey("cards", link.id));
  return found?.arrayBuffer ? Buffer.from(await found.arrayBuffer()) : null;
};

describe("card pack API", () => {
  it("takes the pack only from an app that announces cards, at its limits, and serves the card tools from it", async () => {
    const before = await planStudent(server);
    expect((await put(before.link)).status).toBe(403);
    expect(await tools(before)).not.toContain("flashcards");

    const who = withCards(before);
    const bad = (length?: string) =>
      server.connector.fetch(
        request({
          method: "PUT",
          path: "/v1/cards",
          headers: {
            authorization: `Bearer ${who.link.credential}`,
            ...who.link.app,
            ...(length ? { "content-length": length } : {}),
          },
        }),
      );
    expect([(await bad()).status, (await bad("1000001")).status]).toEqual([411, 413]);
    expect(await tools(who)).toEqual(expect.arrayContaining(["flashcards", "update_flashcards"]));
    expect(await call(who, "flashcards", {})).toMatchObject({ error: { code: "not_available" } });
    expect((await put(who.link)).status).toBe(200);
    expect((await put(who.link)).status).toBe(429);
    server.advance(2 * 60_000);
    expect((await put(who.link)).status).toBe(200);
    expect(await call(who, "flashcards", { query: "schattenpreis" })).toMatchObject({ cards: [{ note: "k00000b" }] });

    const sealed = (await object(who.link)) as Buffer;
    const forms = [await dumpOf(db, ["links"]), sealed.toString("latin1"), ...inflatedIn(sealed)].join("\n");
    for (const word of ["Schattenpreis", "Lagrangefunktion", "la casa", "Mathe Kapitel"])
      expect(forms).not.toContain(word);

    expect((await appCall(server, who.link, "DELETE", "/v1/cards")).status).toBe(204);
    expect(await object(who.link)).toBeNull();
    expect(await call(who, "flashcards", {})).toMatchObject({ error: { code: "not_available" } });
  });

  it("queues more and larger changes for such an app, and never shows them to an older build put over it", async () => {
    const old = await planStudent(server);
    const who = withCards(old);
    await put(who.link);
    const long = Array.from({ length: 600 }, (_, i) => `Wort ${i} :: word number ${i}`).join("\n");
    expect(await call(who, "send_flashcards", { title: "Vokabeln", cards: long })).toMatchObject({ status: "queued" });
    const changed = await call(who, "update_flashcards", {
      deck: "deck-mathe",
      cards: "neu :: new",
      delete: "k00000c",
    });
    expect(changed).toMatchObject({ status: "queued", added: 1, deleted: 1, waiting: 2 });
    for (let i = 0; i < CARD_QUEUE.entries - 2; i++) expect((await writePlan(server, who, tick(i))).error).toBeNull();
    expect((await writePlan(server, who, tick(20))).error?.code).toBe("changes_waiting");

    const shown = (await planShown(server, who.link)) ?? [];
    expect(shown).toHaveLength(CARD_QUEUE.entries);
    const id = shown[1]!.id;
    const sealed = String(json(await appCall(server, who.link, "GET", `/v1/plan/${id}`)).sealed);
    const opened = await openPlanChange(
      platform,
      who.link.key,
      who.link.id,
      id,
      new Uint8Array(Buffer.from(sealed, "base64url")),
    );
    expect(opened).toMatchObject({ kind: "ok", change: { cards: { deck: "deck-mathe", remove: ["k00000c"] } } });

    // The older build is shown the Lernplan changes alone: it would delete the deck and the cards unapplied, however small.
    const listed = (await planShown(server, old.link)) ?? [];
    expect(listed.map((one) => one.id)).toEqual(shown.slice(2, 7).map((one) => one.id));
    expect(await tools(old)).not.toContain("update_flashcards");
  });

  it("offers the tools of the student's own pages to an app that announced them, and shows its changes to no other", async () => {
    const cards = withCards(await planStudent(server));
    expect(await tools(cards)).not.toContain("save_page");
    const who = { ...cards, link: { ...cards.link, app: { ...cards.link.app, [PAGES_HEADER]: "1" } } };
    const sealed = await sealSnapshot(platform, who.link.key, who.link.id, withPageRows(await demoSnapshot()));
    server.advance(2 * 60_000);
    expect((await appCall(server, who.link, "PUT", "/v1/snapshot", { bytes: sealed })).status).toBe(200);
    expect(await tools(who)).toEqual(expect.arrayContaining(["update_flashcards", "pages", "save_page"]));

    const entries = [{ log: "gelesen", values: { text: "Mankiw", seiten: 7 } }];
    const added = await call(who, "add_page_entries", { page: "leseliste", entries });
    expect(added).toMatchObject({ status: "queued", entries: 1 });
    expect(await planShown(server, who.link)).toHaveLength(1);
    expect(await dumpOf(db, ["plan_inbox"])).not.toContain("Mankiw");
    // An older build over it takes cards, but would delete the page's change unapplied.
    expect(await planShown(server, cards.link)).toEqual([]);
    expect(await tools(cards)).not.toContain("pages");
    expect(await planShown(server, who.link)).toHaveLength(1);
  });

  it("counts everyone's stored packs of a day together, and none of a link that asks over and over", async () => {
    const day = Math.floor(server.now() / DAY_MS);
    const written = async (on = day) =>
      (await db.prepare("SELECT writes FROM r2_writes WHERE day = ?").bind(on).first<{ writes: number }>())?.writes ??
      0;
    const who = withCards(await planStudent(server));
    const before = await written();
    const answers = [];
    for (let i = 0; i < 8; i++) answers.push((await put(who.link)).status);
    expect(answers).toEqual([200, ...Array.from({ length: 7 }, () => 429)]);
    expect(await written()).toBe(before + 1);

    // At once: one link's claims store one pack, and all links' together no more than the day holds.
    const packs = d1Store(db, texts).cards!;
    const links = await Promise.all(Array.from({ length: 6 }, async () => (await planStudent(server)).link.id));
    const own = { day: "2026-11-16", every: 1, perDay: 24 };
    const claim = (id: string, at: number, on: number) => packs.claim(id, 10 + at, at, own, { day: on, max: 4 });
    const same = await Promise.all(Array.from({ length: 6 }, () => claim(links[0]!, 5, 20_000)));
    expect([same.filter(Boolean).length, await written(20_000)]).toEqual([1, 1]);
    const all = await Promise.all(links.map((id) => claim(id, 50, 20_001)));
    // The fifth found the day full: one past its cap says so.
    expect([all.filter(Boolean).length, await written(20_001)]).toEqual([4, 5]);

    await db.prepare("INSERT OR REPLACE INTO r2_writes (day, writes) VALUES (?, 20000)").bind(day).run();
    const full = await put(withCards(await planStudent(server)).link);
    expect(full.status).toBe(429);
    expect(Number(full.headers["retry-after"])).toBe(Math.ceil((DAY_MS - (server.now() % DAY_MS)) / 1000));
    await db.prepare("DELETE FROM r2_writes").run();
  });

  it("leaves no object of an upload that ends while its link is being deleted", async () => {
    const store = d1Store(db, texts);
    let upload = async () => {};
    // After the objects went and before the row does: the upload still finds its link.
    const slow = { ...store, deleteLink: async (id: string) => (await upload(), store.deleteLink(id)) };
    const on = testServer(db, undefined, { store: slow });
    const { link } = withCards(await planStudent(on));
    upload = async () => void expect((await put(link, on)).status).toBe(200);
    expect((await appCall(on, link, "DELETE", "/v1/link")).status).toBe(204);
    expect(await object(link)).toBeNull();
  });

  it("deletes the object before the link's row, and a night later any object whose row went without it", async () => {
    const failing = testServer(db, undefined, {
      store: d1Store(db, {
        put: (k, v) => texts.put(k, v),
        get: (k, o) => texts.get(k, o),
        list: (o) => texts.list(o),
        delete: async () => {
          throw new Error("R2 unavailable");
        },
      }),
    });
    const { link } = withCards(await planStudent(failing));
    expect((await put(link, failing)).status).toBe(200);
    expect((await appCall(failing, link, "DELETE", "/v1/link")).status).toBe(503);
    expect(await object(link)).not.toBeNull();
    failing.advance(31 * DAY_MS);
    const later = testServer(db, failing.now(), { store: d1Store(db, texts) });
    await later.connector.sweep();
    expect(await object(link)).toBeNull();
    expect(await db.prepare("SELECT id FROM links WHERE id = ?").bind(link.id).first()).toBeNull();

    // A Worker rolled back to before the card packs deletes the text's object and the row alone.
    const [gone, stays] = [withCards(await planStudent(later)).link, withCards(await planStudent(later)).link];
    expect([(await put(gone, later)).status, (await put(stays, later)).status]).toEqual([200, 200]);
    await texts.put(packKey("text", gone.id), new Uint8Array(100));
    await db.prepare("DELETE FROM links WHERE id = ?").bind(gone.id).run();
    const meter = metered(db);
    const night = testServer(db, later.now(), { store: d1Store(meter.db, texts) });
    expect((await night.connector.sweep()).strayPacks).toBe(2);
    expect([await object(gone), await texts.get(packKey("text", gone.id))]).toEqual([null, null]);
    expect(await object(stays)).not.toBeNull();
    // The connector's share of the 50 queries a cron may make (docs/relay.md); the relay's janitor needs most of the rest.
    expect([...meter.statements.values()].reduce((sum, one) => sum + one.runs, 0)).toBe(13);
    const broken = testServer(db, later.now(), {
      store: d1Store(db, {
        put: (k, v) => texts.put(k, v),
        get: (k, o) => texts.get(k, o),
        delete: (k) => texts.delete(k),
        list: async () => {
          throw new Error("R2 unavailable");
        },
      }),
    });
    expect((await broken.connector.sweep()).strayPacks).toBeNull();
  });
});
