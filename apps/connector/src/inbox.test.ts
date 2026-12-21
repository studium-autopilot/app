/** Core D1 deck inbox invariants: sealing under K, acknowledge gate, isolation, cleanup, body cap, and D1 dump privacy. */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { openDeck } from "@studium-autopilot/connector/client";
import type { D1Database } from "./d1Store";
import {
  appCall,
  connectedStudent,
  decksShown,
  dumpOf,
  json,
  platform,
  secondConnection,
  sendDeck,
  testDatabase,
  testServer,
  type TestServer,
} from "./testing";
import production from "./worker";

let raw: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db: raw, dispose } = await testDatabase()));
afterAll(() => dispose());

let server: TestServer;
beforeEach(() => {
  server = testServer(raw);
});

const DAY_MS = 86_400_000;
const VOCABULARY = "# Kapitel 1\nHaus :: house\nBaum ::: tree\n\nDer {{c1::Hund}} bellt.\n";

describe("D1 deck inbox", () => {
  it("hides decks of unacknowledged connections, serves sealed payload opening with K, and deletes on take", async () => {
    const one = await connectedStudent(server, true);
    expect(
      (await sendDeck(server, one, { title: "Testvokabeln", module: "b110", cards: VOCABULARY })).value?.status,
    ).toBe("queued");
    const id = (
      (await raw.prepare("SELECT id FROM inbox WHERE link_id = ?").bind(one.link.id).first()) as { id: string }
    ).id;
    expect(await decksShown(server, one.link)).toEqual([]);
    expect((await appCall(server, one.link, "GET", `/v1/deck/${id}`)).status).toBe(404);
    expect((await appCall(server, one.link, "POST", `/v1/link/grant/${one.grant}/acknowledge`)).status).toBe(204);
    const got = await appCall(server, one.link, "GET", `/v1/deck/${id}`);
    expect(got.status).toBe(200);
    const opened = await openDeck(
      platform,
      one.link.key,
      one.link.id,
      id,
      new Uint8Array(Buffer.from(String(json(got).sealed), "base64url")),
    );
    expect(opened.kind === "ok" && opened.deck).toMatchObject({ title: "Testvokabeln", module: "B110" });
    expect([
      (await appCall(server, one.link, "DELETE", `/v1/deck/${id}`)).status,
      (await appCall(server, one.link, "DELETE", `/v1/deck/${id}`)).status,
    ]).toEqual([204, 404]);
  });

  it("isolates connections and links, and deletes waiting decks on Trennen, unlink and janitor expiry", async () => {
    const one = await connectedStudent(server);
    const other = await connectedStudent(server);
    const two = await secondConnection(server, one);
    await sendDeck(server, one, { title: "Geheimer Titel", cards: VOCABULARY });
    const [listed] = await decksShown(server, one.link);
    const refused = await sendDeck(server, two, { title: "Andere", cards: "Tisch :: table", replace: true });
    expect(refused.error?.code).toBe("deck_waiting");
    expect(refused.text).not.toContain("Geheimer");
    expect((await appCall(server, other.link, "GET", `/v1/deck/${listed!.id}`)).status).toBe(404);

    expect((await appCall(server, one.link, "DELETE", `/v1/link/grant/${one.grant}`)).status).toBe(204);
    expect((await appCall(server, one.link, "GET", `/v1/deck/${listed!.id}`)).status).toBe(404);

    await sendDeck(server, two, { title: "Alt", cards: VOCABULARY });
    server.advance(14 * DAY_MS);
    expect(await decksShown(server, one.link)).toEqual([]);
    expect((await server.connector.sweep()).decks).toBeGreaterThanOrEqual(1);
  });

  it("refuses 1 MB bodies past the cap without reading the whole stream", async () => {
    const env = { DB: raw, PEPPER: Buffer.from(new Uint8Array(32).fill(7)).toString("base64url") };
    const megabyte = new Uint8Array(1_000_000).fill(0x7b);
    for (const [method, path] of [
      ["POST", "/mcp"],
      ["PUT", "/v1/snapshot"],
      ["POST", "/token"],
    ] as const) {
      let pulled = 0;
      const body = new ReadableStream<Uint8Array>({
        pull(c) {
          if (pulled >= megabyte.length) return c.close();
          c.enqueue(megabyte.subarray(pulled, pulled + 16_384));
          pulled += 16_384;
        },
      });
      const res = await production.fetch(
        new Request(`http://localhost:8787${path}`, {
          method,
          headers: { "content-type": "application/json", authorization: "Bearer dev" },
          body,
          duplex: "half",
        } as RequestInit),
        env,
      );
      expect(res.status, path).toBe(413);
      expect(pulled, path).toBeLessThanOrEqual(65_536 + 3 * 16_384);
    }
  });

  it("holds no plaintext card text, title or chapter in D1", async () => {
    const one = await connectedStudent(server);
    await sendDeck(server, one, {
      title: "TITEL-MARKER-Qz",
      module: "B110",
      cards: "VORDERSEITE-MARKER :: RUECKSEITE-MARKER\n# KAPITEL-MARKER\nx :: y",
    });
    const dump = await dumpOf(raw, ["inbox", "links"]);
    for (const marker of ["TITEL-MARKER", "VORDERSEITE-MARKER", "RUECKSEITE-MARKER", "KAPITEL-MARKER"])
      expect(dump).not.toContain(marker);
  });
});
