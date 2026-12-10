/**
 * The text pack's row (D1) and object (R2) never disagree: an upload R2 refused after its claim leaves the row naming no pack and
 * the app free to send it again at once; and a link the janitor took the pack of, but which was seen again before the sweep and so
 * stays, names no pack either. The janitor asks R2 only for links that hold a pack.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { packBytes, TEXT_SOURCES } from "../../../packages/connector/src/text/testing";
import { d1Store, type D1Database } from "./d1Store";
import { textKey, type R2BucketLike } from "./r2Text";
import { appCall, linkDevice, testDatabase, testServer, type TestLink, type TestServer } from "./testing";

const DAY_MS = 86_400_000;

let db: D1Database;
let texts: R2BucketLike;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, texts, dispose } = await testDatabase()));
afterAll(() => dispose());

const withText = (bucket: R2BucketLike = texts, start?: number) => testServer(db, start, { store: d1Store(db, bucket) });
const put = async (server: TestServer, link: TestLink) => appCall(server, link, "PUT", "/v1/text", { passed: await packBytes(TEXT_SOURCES, link.id, link.key) });
const row = (link: TestLink) => db.prepare("SELECT text_at, text_bytes FROM links WHERE id = ?").bind(link.id).first();

describe("an upload R2 refused", () => {
  it("leaves the row naming no pack, the last pack gone, and the next upload taken at once", async () => {
    const server = withText();
    const link = await linkDevice(server);
    expect((await put(server, link)).status).toBe(200);
    server.advance(10 * 60_000);
    // R2 stores a shorter object than the body declared: the store deletes it and reports the put as failed.
    const short: R2BucketLike = { ...texts, put: (key) => texts.put(key, new Uint8Array(3)), get: (key, options) => texts.get(key, options), delete: (keys) => texts.delete(keys) };
    expect((await put(withText(short, server.now()), link)).status).toBe(503);
    expect(await row(link)).toEqual({ text_at: null, text_bytes: null });
    expect(await texts.get(textKey(link.id))).toBeNull();
    expect((await put(withText(texts, server.now() + 1), link)).status).toBe(200);
  });
});

describe("the janitor", () => {
  it("asks R2 only for stale links that hold a pack", async () => {
    const server = withText();
    const [packed, packless] = [await linkDevice(server), await linkDevice(server)];
    expect((await put(server, packed)).status).toBe(200);
    const store = d1Store(db, texts);
    const now = server.now() + 31 * DAY_MS;
    const stale = (await store.staleLinks?.({ now, unseenSince: now - 30 * DAY_MS, unpairedSince: now - DAY_MS, unusedClientsSince: now })) ?? [];
    expect(stale).toContain(packed.id);
    expect(stale).not.toContain(packless.id);
  });

  it("a link seen between the pack's delete and the sweep stays, naming no pack", async () => {
    const server = withText();
    const link = await linkDevice(server);
    expect((await put(server, link)).status).toBe(200);
    server.advance(31 * DAY_MS);
    // The app checks in, and makes a pairing code, while R2 deletes the pack.
    const seen: R2BucketLike = {
      put: (key, value) => texts.put(key, value),
      get: (key, options) => texts.get(key, options),
      delete: async (keys) => {
        await db.prepare("UPDATE links SET seen_at = ?1, paired_at = ?1 WHERE id = ?2").bind(server.now(), link.id).run();
        await texts.delete(keys);
      },
    };
    await withText(seen, server.now()).connector.sweep();
    expect(await texts.get(textKey(link.id))).toBeNull();
    expect(await row(link)).toEqual({ text_at: null, text_bytes: null });
  });
});
