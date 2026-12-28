/** Rule 10: Document text pack on D1 + R2 — sealed under K, R2-delete-before-D1, daily R2 read cap, and no plaintext in D1/R2. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { packBytes, TEXT_SOURCES } from "../../../packages/connector/src/text/testing";
import { d1Store, type D1Database } from "./d1Store";
import { packKey, type R2BucketLike } from "./r2Packs";
import {
  appCall,
  connectedStudent,
  dumpOf,
  inflatedIn,
  json,
  linkDevice,
  mcpCall,
  request,
  testDatabase,
  testServer,
  toolCall,
  type TestLink,
  type TestServer,
} from "./testing";

const DAY_MS = 86_400_000;
let db: D1Database;
let texts: R2BucketLike;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, texts, dispose } = await testDatabase()));
afterAll(() => dispose());

const deletesFail = (): R2BucketLike => ({
  put: (k, v) => texts.put(k, v),
  get: (k, o) => texts.get(k, o),
  list: (o) => texts.list(o),
  delete: async () => {
    throw new Error("R2 unavailable");
  },
});
const withText = (bucket: R2BucketLike = texts, start?: number) =>
  testServer(db, start, { store: d1Store(db, bucket) });
const put = async (server: TestServer, link: TestLink) =>
  appCall(server, link, "PUT", "/v1/text", { passed: await packBytes(TEXT_SOURCES, link.id, link.key) });
const stored = async (link: TestLink) => {
  const obj = await texts.get(packKey("text", link.id));
  return obj?.arrayBuffer ? new Uint8Array(await obj.arrayBuffer()) : null;
};
const row = (link: TestLink) =>
  db.prepare("SELECT text_at, text_bytes, texts_today FROM links WHERE id = ?").bind(link.id).first();

describe("text pack API, R2/D1 ordering, and privacy", () => {
  it("stores sealed pack, validates headers/caps/rate limits, serves text tools, and blocks wrong-key packs", async () => {
    const server = withText();
    const student = await connectedStudent(server);
    const bad = (headers: Record<string, string>) =>
      server.connector.fetch(
        request({
          method: "PUT",
          path: "/v1/text",
          headers: { authorization: `Bearer ${student.link.credential}`, ...student.link.app, ...headers },
        }),
      );
    expect((await bad({})).status).toBe(411);
    expect((await bad({ "content-length": "3000001" })).status).toBe(413);
    expect((await put(server, student.link)).status).toBe(200);
    expect((await put(server, student.link)).status).toBe(429);

    const names = () =>
      mcpCall(server, student.access, { jsonrpc: "2.0", id: 1, method: "tools/list" }).then((r) =>
        (json(r).result as { tools: { name: string }[] }).tools.map((t) => t.name),
      );
    expect((await names()).slice(-2)).toEqual(["search_documents", "read_document"]);
    const found = json(await toolCall(server, student.access, "search_documents", { query: "lagrange" })).result as {
      structuredContent: { results: { document: string }[] };
    };
    expect(found.structuredContent.results.map((h) => h.document)).toEqual(["9001", "9002"]);

    // R2/D1 holds no plaintext or compressed plaintext.
    const object = Buffer.from((await stored(student.link)) as Uint8Array);
    const forms = [await dumpOf(db, ["links"]), object.toString("utf8"), ...inflatedIn(object)].join("\n");
    for (const word of ["Lagrangefunktion", "Haushaltsoptimum", "Studienordnung"]) expect(forms).not.toContain(word);

    // Pack sealed under another link's key is unreadable.
    const other = await linkDevice(server);
    server.advance(10 * 60_000);
    expect(
      (
        await appCall(server, student.link, "PUT", "/v1/text", {
          passed: await packBytes(TEXT_SOURCES, other.id, other.key),
        })
      ).status,
    ).toBe(200);
    const unreadable = json(await toolCall(server, student.access, "search_documents", { query: "lagrange" }))
      .result as { isError: boolean };
    expect(unreadable.isError).toBe(true);

    expect((await appCall(server, student.link, "DELETE", "/v1/text")).status).toBe(204);
    expect(await stored(student.link)).toBeNull();
    expect((await put(testServer(db), await linkDevice(testServer(db)))).status).toBe(503);
  });

  it("enforces global daily R2 read cap and deletes R2 object before D1 rows on unlink/janitor", async () => {
    const reads = d1Store(db, texts).text!;
    const day = 20_000;
    const at = await Promise.all(Array.from({ length: 6 }, () => reads.reserveReads(day, 25, 100)));
    expect(at.filter(Boolean)).toHaveLength(4);
    expect(await reads.reserveReads(day, 25, 100)).toBe(false);

    const failing = withText(deletesFail());
    const link = await linkDevice(failing);
    expect((await put(failing, link)).status).toBe(200);
    expect((await appCall(failing, link, "DELETE", "/v1/link")).status).toBe(503);
    expect(await row(link)).not.toBeNull();
    failing.advance(31 * DAY_MS);
    await failing.connector.sweep();
    expect([await stored(link), await row(link)]).toEqual([expect.any(Uint8Array), expect.any(Object)]);
    await withText(texts, failing.now()).connector.sweep();
    expect([await stored(link), await row(link)]).toEqual([null, null]);
  });
});
