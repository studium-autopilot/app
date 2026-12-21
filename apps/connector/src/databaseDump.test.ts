/** Rule 10: D1 dump holds no K/secret/token/code/plaintext; logs leak no secret; hourly sweep clears expired pairing rows; Alle trennen deletes all. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { LogEntry } from "@studium-autopilot/connector";
import type { D1Database } from "./d1Store";
import {
  appCall,
  authorizeQuery,
  CLAUDE,
  connect,
  dumpOf,
  json,
  linkDevice,
  mcpCall,
  newCode,
  openConsent,
  pkce,
  redirectParams,
  submitCode,
  testDatabase,
  testServer,
  tokenCall,
  toolCall,
  upload,
} from "./testing";
import { variant } from "./testingAttacks";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

const dump = () => dumpOf(db, ["links", "grants", "pending", "clients", "inbox"]);
const leftOf = (linkId: string) =>
  db
    .prepare(
      "SELECT (SELECT COUNT(*) FROM links WHERE id = ?1) AS links, (SELECT COUNT(*) FROM grants WHERE link_id = ?1) AS grants, (SELECT COUNT(*) FROM pending WHERE link_id = ?1) AS pending",
    )
    .bind(linkId)
    .first();

describe("D1 dump, logs, sweep and deletion", () => {
  it("holds no K, upload secret, token, code, session, snapshot plaintext or deck plaintext in D1", async () => {
    const server = testServer(db);
    const marker = "PLAINTEXT-MARKER-Zqx";
    const link = await linkDevice(server);
    await upload(server, link, await variant((s) => ((s.modules as unknown as { name: string }[])[0]!.name = marker)));
    const pairing = pkce();
    const code = await newCode(server, link);
    const { session } = await openConsent(server, authorizeQuery(pairing));
    const authorization = redirectParams(await submitCode(server, session as string, code)).code as string;
    const open = await newCode(server, link);
    const tokens = json(
      await tokenCall(server, {
        grant_type: "authorization_code",
        code: authorization,
        client_id: CLAUDE,
        redirect_uri: pairing.redirectUri,
        code_verifier: pairing.verifier,
      }),
    ) as { access_token: string; refresh_token: string };
    expect(
      (
        await toolCall(server, tokens.access_token, "send_flashcards", {
          title: "DECK-TITLE-MARKER",
          cards: "DECK-FRONT-MARKER :: DECK-BACK-MARKER",
        })
      ).status,
    ).toBe(200);
    const text = await dump();
    const forbidden = [
      Buffer.from(link.key).toString("base64url"),
      Buffer.from(link.key).toString("base64"),
      Buffer.from(link.key).toString("hex"),
      link.credential.split(".")[1]!,
      tokens.access_token.split(".")[1]!,
      tokens.refresh_token.split(".")[1]!,
      open,
      open.replace(/-/g, ""),
      session as string,
      marker,
      "DECK-FRONT-MARKER",
      "DECK-TITLE-MARKER",
    ];
    expect(forbidden.filter((s) => text.includes(s))).toEqual([]);
  });

  it("logs no token, grant/link id, argument or forged string, sweeps expired codes, and deletes everything on Alle trennen", async () => {
    const entries: LogEntry[] = [];
    const server = testServer(db, undefined, { log: (entry) => entries.push(entry) });
    const link = await linkDevice(server);
    await upload(server, link);
    const tokens = await connect(server, link.code);
    await mcpCall(server, tokens.access_token, {
      jsonrpc: "2.0",
      id: "ID-SECRET",
      method: "tools/call",
      params: { name: "dates", arguments: { module: "SECRET-ARG" } },
    });
    await mcpCall(server, tokens.access_token, { jsonrpc: "2.0", id: 2, method: "evil\nINJECTED", params: {} });
    const logText = JSON.stringify(entries);
    for (const secret of [
      tokens.access_token,
      tokens.access_token.split(".")[0]!,
      link.id,
      "SECRET-ARG",
      "ID-SECRET",
      "INJECTED",
    ]) {
      expect(logText).not.toContain(secret);
    }

    await newCode(server, link);
    server.advance(11 * 60_000);
    await server.connector.sweepExpired();
    expect(await leftOf(link.id)).toEqual({ links: 1, grants: 1, pending: 0 });

    expect((await appCall(server, link, "DELETE", "/v1/link")).status).toBe(204);
    expect((await mcpCall(server, tokens.access_token, { jsonrpc: "2.0", id: 1, method: "tools/list" })).status).toBe(
      401,
    );
    expect(await dump()).not.toContain(link.id);
  });
});
