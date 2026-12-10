/**
 * Step 5's wait for the address (`arrival` in `scripts/httpsRules.ts`, `scripts/address-wait.mjs`). It used to count the
 * issuer alone, which the version before this one gives too, so the check after it could meet the old code; and a canonical
 * address that refuses itself as plain HTTP waited out its 20 minutes and then said "run again", where the previous version
 * has to come back (docs/connector.md › HTTPS only). One good answer ended the wait, so the checks after it could still meet an
 * edge on the old code (review H2-1): it takes three in a row now.
 */
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ARRIVAL_PATH, arrival, type Answer } from "../scripts/httpsRules";
import type { D1Database } from "./d1Store";
import { testDatabase } from "./testing";
import production from "./worker";

const HOST = "mcp.studium-autopilot.de";
const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "address-wait.mjs");
const PEPPER = "ZGV2LW9ubHktcGVwcGVyLW5vdC1hLXNlY3JldC0wMDE";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

/** The production Worker's answer to the wait's request at `url`, as the wait sees one. */
async function asked(url: string, headers: Record<string, string> = {}): Promise<Answer> {
  const response = await production.fetch(new Request(url, { headers }), { DB: db, PEPPER });
  return { status: response.status, location: response.headers.get("location"), hsts: response.headers.get("strict-transport-security"), body: await response.text() };
}

describe("arrival", () => {
  const origin = `https://${HOST}`;

  it("is there once the canonical address answers with its issuer and HSTS, and over plain loopback (the dry run) without HSTS", async () => {
    expect(arrival(origin, await asked(`${origin}${ARRIVAL_PATH}`))).toEqual({ kind: "arrived" });
    expect(arrival("http://127.0.0.1:8797", await asked(`http://127.0.0.1:8797${ARRIVAL_PATH}`))).toEqual({ kind: "arrived" });
  });

  // Not "the version before" in what it prints: since 22.11.2026 that one sends HSTS too.
  it("waits on a version that gives the same issuer without HSTS of a year, as those before 22.11.2026 did", async () => {
    const before = { ...(await asked(`${origin}${ARRIVAL_PATH}`)), hsts: null };
    expect(arrival(origin, before)).toEqual({ kind: "waiting", last: `HTTP 200, issuer ${origin}, no HSTS of a year with includeSubDomains` });
    expect(arrival(origin, { ...before, hsts: "max-age=300" })).toMatchObject({ kind: "waiting" });
  });

  it("stops at once when the address refuses itself as plain HTTP: waiting would not bring the previous version back", async () => {
    const refused = await asked(`${origin}${ARRIVAL_PATH}`, { "x-forwarded-proto": "http" });
    expect(refused.status).toBe(403);
    expect(arrival(origin, refused)).toEqual({ kind: "refused" });
  });

  it("waits on anything else: the zone's parking, another issuer, no PEPPER, no connection", async () => {
    const parking = { status: 200, location: null, hsts: null, body: "<!DOCTYPE html><html>parked</html>" };
    expect(arrival(origin, parking)).toEqual({ kind: "waiting", last: "HTTP 200" });
    expect(arrival(origin, { ...parking, body: JSON.stringify({ issuer: `${origin}.` }) })).toEqual({ kind: "waiting", last: `HTTP 200, issuer ${origin}.` });
    expect(arrival(origin, { ...parking, status: 503, body: JSON.stringify({ error: "not_configured" }) })).toEqual({ kind: "waiting", last: "HTTP 503" });
    expect(arrival(origin, { ...parking, status: 403, body: "error code: 1003" })).toEqual({ kind: "waiting", last: "HTTP 403" });
    expect(arrival(origin, { status: 0, location: null, hsts: null, body: "", error: "ERR_TLS_CERT_ALTNAME_INVALID" })).toEqual({ kind: "waiting", last: "ERR_TLS_CERT_ALTNAME_INVALID" });
  });
});

/**
 * A server on 127.0.0.1 whose answers `answer` gives for the path asked and the request's number (from 1), and address-wait.mjs
 * run against it, `seconds` between its answers; `asked` is how many requests it sent.
 */
async function waitOn(answer: (path: string, base: string, n: number) => Promise<Response>, minutes: string, seconds = "0.05"): Promise<{ code: number | null; stdout: string; asked: number }> {
  let base = "";
  let asked = 0;
  const server = createServer((incoming, outgoing) => {
    void answer(incoming.url ?? "/", base, ++asked).then(async (response) => {
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(Buffer.from(await response.arrayBuffer()));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const child = spawn(process.execPath, [SCRIPT, base, minutes, seconds], { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    child.stdout.on("data", (data) => (stdout += data));
    const code = await new Promise<number | null>((resolve) => child.on("close", resolve));
    return { code, stdout, asked };
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe("address-wait.mjs", () => {
  const worker = (path: string, base: string) => production.fetch(new Request(`${base}${path}`), { DB: db, PEPPER });
  const parked = () => Promise.resolve(new Response("<html>parked</html>"));
  const plain = { "x-forwarded-proto": "http" };
  const refusing = (path: string) => production.fetch(new Request(`https://${HOST}${path}`, { headers: plain }), { DB: db, PEPPER });

  it("exits 0 once the Worker has answered as a version that serves HTTPS only three times in a row", async () => {
    const waited = await waitOn(worker, "1");
    expect(waited).toMatchObject({ code: 0, asked: 3, stdout: expect.stringMatching(/answers as a version that serves HTTPS only, 3 times in a row, after \d+ s/) });
  });

  it("starts the count again after any other answer, as from an edge still on older code", async () => {
    const good = new Set([2, 4, 5, 7, 8, 9]);
    const waited = await waitOn((path, base, n) => (good.has(n) ? worker(path, base) : parked()), "1");
    expect(waited).toMatchObject({ code: 0, asked: 9 });
  });

  it("exits 3 at once when the address refuses itself as plain HTTP, also after good answers", async () => {
    const waited = await waitOn(refusing, "20");
    expect(waited).toMatchObject({ code: 3, asked: 1, stdout: expect.stringContaining("refuses itself as plain HTTP (403 https_required)") });
    const late = await waitOn((path, base, n) => (n <= 2 ? worker(path, base) : refusing(path)), "20");
    expect(late).toMatchObject({ code: 3, asked: 3 });
  });

  it("exits 1 with the last answer when the time is up, two good answers in a row not being enough, and 2 on a wrong call", async () => {
    expect(await waitOn(parked, "0.01")).toMatchObject({ code: 1, stdout: expect.stringContaining("last answer: HTTP 200") });
    const flapping = await waitOn((path, base, n) => (n % 3 === 0 ? parked() : worker(path, base)), "0.01", "0.1");
    expect(flapping).toMatchObject({ code: 1, stdout: expect.stringMatching(/last answer: (HTTP 200|as a version that serves HTTPS only, [12] of 3 in a row)\n/) });
    for (const wrong of [[`https://${HOST}/mcp`, "20"], [`https://${HOST}`, "20", "0"]]) {
      const child = spawn(process.execPath, [SCRIPT, ...wrong], { stdio: "ignore" });
      expect(await new Promise((resolve) => child.on("close", resolve))).toBe(2);
    }
  });
});
