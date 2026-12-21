/**
 * Miniflare's rows written per SQL statement for the requests the e2e run makes (`local.e2e.ts`: pair, revoke), in process and
 * without a server: the reference `scripts/d1-measure.mjs` holds D1's own counts against (`wrangler d1 insights`)
 * (docs/connector.md › Deploying › D1 measurements). Writes E2E_WRITES as JSON: `{ "<SQL>": { runs, written, read } }`.
 *   E2E_STEP=writes E2E_WRITES=<file> npm run e2e -w @studium-autopilot/connector-worker
 */
import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { d1Store } from "../src/d1Store";
import {
  appCall,
  authorizeQuery,
  json,
  linkDevice,
  mcpCall,
  newCode,
  openConsent,
  pkce,
  redirectParams,
  request,
  submitCode,
  testDatabase,
  testServer,
  tokenCall,
  toolCall,
  upload,
  type TestServer,
} from "../src/testing";
import { metered } from "../src/testingAttacks";

const LOOPBACK = "http://127.0.0.1:53682/callback";

/** An AI client as the e2e's SDK client: registered (DCR), signed in with the code, its tokens exchanged. */
async function signIn(server: TestServer, code: string) {
  const registered = await server.connector.fetch(
    request({
      method: "POST",
      path: "/register",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ redirect_uris: [LOOPBACK], token_endpoint_auth_method: "none" }),
    }),
  );
  const clientId = json(registered).client_id as string;
  const pairing = pkce(clientId, LOOPBACK);
  const { session } = await openConsent(server, authorizeQuery(pairing));
  const authorization = redirectParams(await submitCode(server, session as string, code)).code as string;
  const tokens = json(
    await tokenCall(server, {
      grant_type: "authorization_code",
      code: authorization,
      client_id: clientId,
      redirect_uri: LOOPBACK,
      code_verifier: pairing.verifier,
    }),
  );
  return { clientId, access: tokens.access_token as string, refresh: tokens.refresh_token as string };
}

describe.runIf(process.env.E2E_STEP === "writes")("writes", () => {
  it("counts the rows each statement writes over the e2e's requests", async () => {
    const { db, dispose } = await testDatabase();
    const meter = metered(db);
    const server = testServer(db, undefined, { store: d1Store(meter.db) });
    // pair
    const link = await linkDevice(server);
    expect((await upload(server, link)).status).toBe(200);
    const first = await signIn(server, link.code);
    expect((await toolCall(server, first.access, "overview", { days: 3 })).status).toBe(200);
    expect((await toolCall(server, first.access, "study_progress")).status).toBe(200);
    // revoke
    expect((await toolCall(server, first.access, "todos")).status).toBe(200);
    expect((await appCall(server, link, "DELETE", `/v1/link/grant/${first.access.split(".")[0]}`)).status).toBe(204);
    expect((await mcpCall(server, first.access, { jsonrpc: "2.0", id: 1, method: "tools/list" })).status).toBe(401);
    const second = await signIn(server, await newCode(server, link));
    const revoked = await server.connector.fetch(
      request({
        method: "POST",
        path: "/revoke",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ token: second.refresh, client_id: second.clientId }).toString(),
      }),
    );
    expect(revoked.status).toBe(200);
    expect((await appCall(server, link, "GET", "/v1/link")).status).toBe(200);
    expect(
      (await appCall(server, link, "POST", `/v1/link/grant/${second.access.split(".")[0]}/acknowledge`)).status,
    ).toBe(204);
    expect((await appCall(server, link, "GET", "/v1/link")).status).toBe(200);
    expect((await appCall(server, link, "DELETE", "/v1/link")).status).toBe(204);

    const counts = Object.fromEntries([...meter.statements].filter(([, count]) => count.written > 0));
    writeFileSync(process.env.E2E_WRITES ?? "writes.json", JSON.stringify(counts, null, 2));
    console.log(`${Object.keys(counts).length} statements wrote ${meter.totals.written} rows in all`);
    await dispose();
  });
});
