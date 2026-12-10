/**
 * The text pack on D1 and R2 (docs/connector.md › Document text): `PUT /v1/text` with its caps and limits, checked by the
 * statement that writes so uploads at once store one; `text_off` without the bucket; the pack deleted with `DELETE /v1/text`,
 * with the link, and by the janitor before the rows, a link whose pack couldn't be deleted kept for the next run; the tools on a
 * link once it stored one; and nothing readable in D1 or in the object.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { packBytes, TEXT_SOURCES } from "../../../packages/connector/src/text/testing";
import { d1Store, type D1Database } from "./d1Store";
import { textKey, type R2BucketLike } from "./r2Text";
import { appCall, connectedStudent, dumpOf, inflatedIn, json, linkDevice, mcpCall, request, testDatabase, testServer, toolCall, type TestLink, type TestServer } from "./testing";

const DAY_MS = 86_400_000;
const TEN_MINUTES = 10 * 60_000;

let db: D1Database;
let texts: R2BucketLike;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, texts, dispose } = await testDatabase()));
afterAll(() => dispose());

/** The bucket with its deletes failing, as R2 down. */
const deletesFail = (): R2BucketLike => ({
  put: (key, value) => texts.put(key, value),
  get: (key, options) => texts.get(key, options),
  delete: async () => {
    throw new Error("R2 unavailable");
  },
});

const withText = (bucket: R2BucketLike = texts, start?: number) => testServer(db, start, { store: d1Store(db, bucket) });
const put = async (server: TestServer, link: TestLink) => appCall(server, link, "PUT", "/v1/text", { passed: await packBytes(TEXT_SOURCES, link.id, link.key) });
const stored = async (link: TestLink) => {
  const object = await texts.get(textKey(link.id));
  return object?.arrayBuffer ? new Uint8Array(await object.arrayBuffer()) : null;
};
const row = (link: TestLink) => db.prepare("SELECT text_at, text_bytes, texts_today FROM links WHERE id = ?").bind(link.id).first();

describe("PUT /v1/text", () => {
  it("stores the body as the link's pack, its row naming when and how large", async () => {
    const server = withText();
    const link = await linkDevice(server);
    const pack = await packBytes(TEXT_SOURCES, link.id, link.key);
    const answer = await appCall(server, link, "PUT", "/v1/text", { passed: pack });
    expect([answer.status, json(answer)]).toEqual([200, { at: server.now() }]);
    expect(await stored(link)).toEqual(pack);
    expect(await row(link)).toEqual({ text_at: server.now(), text_bytes: pack.length, texts_today: 1 });
  });

  it("refuses a body without a length, past the cap or too short to be a pack, before anything is written", async () => {
    const server = withText();
    const link = await linkDevice(server);
    const call = (headers: Record<string, string>, passed?: Uint8Array) =>
      server.connector.fetch(request({ method: "PUT", path: "/v1/text", headers: { authorization: `Bearer ${link.credential}`, ...link.app, ...headers }, ...(passed ? { passed } : {}) }));
    expect((await call({})).status).toBe(411);
    expect((await call({ "content-length": "3000001" })).status).toBe(413);
    expect((await call({ "content-length": "21" }, new Uint8Array(21))).status).toBe(400);
    expect(await row(link)).toEqual({ text_at: null, text_bytes: null, texts_today: 0 });
  });

  it("takes one every 10 minutes and six a Berlin day", async () => {
    const server = withText();
    const link = await linkDevice(server);
    expect((await put(server, link)).status).toBe(200);
    const soon = await put(server, link);
    expect([soon.status, json(soon).retry_after]).toEqual([429, 600]);
    for (let upload = 2; upload <= 6; upload++) {
      server.advance(TEN_MINUTES);
      expect((await put(server, link)).status, `upload ${upload}`).toBe(200);
    }
    server.advance(TEN_MINUTES);
    expect(json(await put(server, link))).toEqual({ error: "rate_limited", retry_after: 3600 });
  });

  it("of 20 uploads at once stores one and counts one", async () => {
    const server = withText();
    const link = await linkDevice(server);
    const pack = await packBytes(TEXT_SOURCES, link.id, link.key);
    const answers = await Promise.all(Array.from({ length: 20 }, () => appCall(server, link, "PUT", "/v1/text", { passed: pack })));
    expect(answers.filter((answer) => answer.status === 200)).toHaveLength(1);
    expect(answers.filter((answer) => answer.status === 429)).toHaveLength(19);
    expect(await row(link)).toMatchObject({ texts_today: 1 });
  });

  it("answers text_off where the Worker has no bucket, and a delete there with nothing stored is done", async () => {
    const server = testServer(db);
    const link = await linkDevice(server);
    expect([(await put(server, link)).status, json(await put(server, link)).error]).toEqual([503, "text_off"]);
    expect((await appCall(server, link, "DELETE", "/v1/text")).status).toBe(204);
  });
});

describe("the text tools on /mcp", () => {
  it("are offered once the link stored a pack, answer from it, and go with DELETE /v1/text", async () => {
    const server = withText();
    const student = await connectedStudent(server);
    const names = async () => ((json(await mcpCall(server, student.access, { jsonrpc: "2.0", id: 1, method: "tools/list" })).result as { tools: { name: string }[] }).tools).map((tool) => tool.name);
    expect(await names()).not.toContain("search_documents");
    expect((await put(server, student.link)).status).toBe(200);
    expect((await names()).slice(-2)).toEqual(["search_documents", "read_document"]);
    const found = json(await toolCall(server, student.access, "search_documents", { query: "lagrange" })).result as { structuredContent: { results: { document: string }[] } };
    expect(found.structuredContent.results.map((hit) => hit.document)).toEqual(["9001", "9002"]);
    const read = json(await toolCall(server, student.access, "read_document", { document: "9002" })).result as { structuredContent: { text: { page: number }[] } };
    expect(read.structuredContent.text.map((page) => page.page)).toEqual([1, 2]);
    expect((await appCall(server, student.link, "DELETE", "/v1/text")).status).toBe(204);
    expect(await stored(student.link)).toBeNull();
    expect(await names()).not.toContain("search_documents");
  });

  it("a pack sealed under another link's key is unreadable, not a guess", async () => {
    const server = withText();
    const student = await connectedStudent(server);
    const other = await linkDevice(server);
    const foreign = await packBytes(TEXT_SOURCES, other.id, other.key);
    expect((await appCall(server, student.link, "PUT", "/v1/text", { passed: foreign })).status).toBe(200);
    const answer = json(await toolCall(server, student.access, "search_documents", { query: "lagrange" })).result as { isError: boolean; content: { text: string }[] };
    expect([answer.isError, JSON.parse(answer.content[0]?.text ?? "{}").error.code]).toEqual([true, "not_available"]);
  });
});

describe("R2's reads of the day", () => {
  it("are counted for everyone together by one statement, which never takes past the cap, also when isolates ask at once", async () => {
    const reads = d1Store(db, texts).text;
    if (!reads) throw new Error("no text store");
    const day = 20_000;
    expect(await reads.reserveReads(day, 25, 100)).toBe(true);
    const at = await Promise.all(Array.from({ length: 10 }, () => reads.reserveReads(day, 25, 100)));
    expect(at.filter(Boolean)).toHaveLength(3);
    expect(await reads.reserveReads(day, 25, 100)).toBe(false);
    expect(await reads.reserveReads(day + 1, 25, 100)).toBe(true);
    expect(await reads.reserveReads(day + 2, 101, 100)).toBe(false);
    expect((await db.prepare("SELECT day, reads FROM r2_reads WHERE day BETWEEN ? AND ? ORDER BY day").bind(day, day + 2).all()).results).toEqual([
      { day, reads: 100 },
      { day: day + 1, reads: 25 },
    ]);
  });

  it("once spent, a text call reads nothing from R2 and says so", async () => {
    const server = withText();
    const student = await connectedStudent(server);
    expect((await put(server, student.link)).status).toBe(200);
    const today = Math.floor(server.now() / DAY_MS);
    await db.prepare("INSERT INTO r2_reads (day, reads) VALUES (?, 300000) ON CONFLICT (day) DO UPDATE SET reads = 300000").bind(today).run();
    const answer = json(await toolCall(server, student.access, "search_documents", { query: "lagrange" })).result as { isError: boolean; content: { text: string }[] };
    expect([answer.isError, JSON.parse(answer.content[0]?.text ?? "{}").error.code]).toEqual([true, "rate_limited"]);
    await db.prepare("DELETE FROM r2_reads WHERE day = ?").bind(today).run();
  });
});

describe("deleting the pack", () => {
  it("DELETE /v1/link deletes the object first; while R2 fails it answers 503 and the link stays", async () => {
    const failing = withText(deletesFail());
    const link = await linkDevice(failing);
    expect((await put(failing, link)).status).toBe(200);
    const refused = await appCall(failing, link, "DELETE", "/v1/link");
    expect([refused.status, json(refused).error]).toEqual([503, "temporarily_unavailable"]);
    expect(await row(link)).not.toBeNull();
    const server = withText(texts, failing.now());
    expect((await appCall(server, link, "DELETE", "/v1/link")).status).toBe(204);
    expect([await stored(link), await row(link)]).toEqual([null, null]);
  });

  it("the janitor deletes a stale link's pack before its rows, and keeps a link whose pack it couldn't delete", async () => {
    const failing = withText(deletesFail());
    const link = await linkDevice(failing);
    expect((await put(failing, link)).status).toBe(200);
    failing.advance(31 * DAY_MS);
    await failing.connector.sweep();
    expect(await stored(link)).not.toBeNull();
    expect(await row(link)).not.toBeNull();
    const server = withText(texts, failing.now());
    await server.connector.sweep();
    expect([await stored(link), await row(link)]).toEqual([null, null]);
  });

  it("an upload whose link went while it was written leaves no object, and says the link is gone", async () => {
    const server = withText();
    const link = await linkDevice(server);
    // The app deletes everything as the pack streams in: the row goes after the claim, before the object is written.
    const racing: R2BucketLike = {
      put: async (key, value) => {
        await db.prepare("DELETE FROM links WHERE id = ?").bind(link.id).run();
        return texts.put(key, value);
      },
      get: (key, options) => texts.get(key, options),
      delete: (keys) => texts.delete(keys),
    };
    const answer = await put(withText(racing, server.now()), link);
    expect([answer.status, json(answer)]).toEqual([404, { error: "not_found" }]);
    expect(await stored(link)).toBeNull();
  });
});

describe("a copy of D1 and the bucket", () => {
  it("holds none of the pack's text, encoded or compressed", async () => {
    const server = withText();
    const link = await linkDevice(server);
    expect((await put(server, link)).status).toBe(200);
    const object = Buffer.from((await stored(link)) as Uint8Array);
    const forms = [await dumpOf(db, ["links"]), object.toString("latin1"), object.toString("utf8"), ...inflatedIn(object)].join("\n");
    for (const word of ["Lagrangefunktion", "Haushaltsoptimum", "Studienordnung", "Kapitel 3", "S100 Mathematik"]) expect(forms).not.toContain(word);
  });
});
