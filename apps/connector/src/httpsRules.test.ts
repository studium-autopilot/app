/**
 * Step 5's HTTPS check (`scripts/httpsRules.ts`, `scripts/https-check.mjs`) against the production Worker as Cloudflare hands it
 * each address (the trailing-dot host among them), and against the answers the live address gave on 22.11.2026, before the
 * Worker served HTTPS only. Step 5's wait before it: `addressWait.test.ts`.
 */
import { spawn } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { judge, probes, type Answer, type Role } from "../scripts/httpsRules";
import type { D1Database } from "./d1Store";
import { HSTS } from "./https";
import { testDatabase } from "./testing";
import production from "./worker";

const HOST = "mcp.studium-autopilot.de";
const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts", "https-check.mjs");
const PEPPER = "ZGV2LW9ubHktcGVwcGVyLW5vdC1hLXNlY3JldC0wMDE";

let db: D1Database;
let dispose: () => Promise<void>;
beforeAll(async () => ({ db, dispose } = await testDatabase()));
afterAll(() => dispose());

/** The production Worker's answer to `probe` at `origin`, as the check sees one. */
async function answerAt(origin: string, probe: ReturnType<typeof probes>[number]): Promise<Answer> {
  const response = await production.fetch(new Request(`${origin}${probe.path}`, { method: probe.method, headers: probe.headers, ...(probe.body === undefined ? {} : { body: probe.body }) }), { DB: db, PEPPER });
  return { status: response.status, location: response.headers.get("location"), hsts: response.headers.get("strict-transport-security"), body: await response.text() };
}

const AS_CLOUDFLARE_HANDS_IT: [Role, string][] = [
  ["canonical", `https://${HOST}`],
  ["http", `http://${HOST}`],
  ["http", `http://${HOST}:8080`],
  ["other-https", `https://${HOST}:8443`],
  ["other-https", `https://${HOST}.`],
];

describe("step 5's HTTPS check", () => {
  it("passes the production Worker at each address Cloudflare hands it", async () => {
    for (const [role, origin] of AS_CLOUDFLARE_HANDS_IT) {
      for (const probe of probes(role)) expect([origin, probe.path, judge(HOST, role, probe, await answerAt(origin, probe))]).toEqual([origin, probe.path, null]);
    }
  });

  it("fails on what the live address answered on 22.11.2026", () => {
    const [metadata] = probes("http");
    const live = { status: 200, location: null, hsts: null, body: JSON.stringify({ issuer: `http://${HOST}` }) };
    expect(judge(HOST, "http", metadata!, live)).toMatch(/not redirected/);
    expect(judge(HOST, "canonical", probes("canonical")[0]!, { ...live, body: JSON.stringify({ issuer: `https://${HOST}` }) })).toMatch(/no HSTS/);
    expect(judge(HOST, "other-https", metadata!, { ...live, hsts: HSTS, body: JSON.stringify({ issuer: `https://${HOST}:8443` }) })).toMatch(/not redirected/);
    // The trailing-dot host, served by the version before this fix as a connector of its own, and redirected to itself.
    expect(judge(HOST, "other-https", metadata!, { ...live, hsts: HSTS, body: JSON.stringify({ issuer: `https://${HOST}.` }) })).toMatch(/not redirected/);
    expect(judge(HOST, "other-https", metadata!, { status: 301, location: `https://${HOST}.${metadata!.path}`, hsts: HSTS, body: "" })).toMatch(/not the same path on https:\/\/mcp\.studium-autopilot\.de$/);
  });

  it("fails on a redirect elsewhere, a redirect with a body, HSTS over plain HTTP, a weak HSTS, a refusal without its code and no answer", () => {
    const [metadata, , credential] = probes("http");
    const moved = { status: 301, location: `https://${HOST}/.well-known/oauth-authorization-server`, hsts: null, body: "" };
    expect(judge(HOST, "http", metadata!, moved)).toBeNull();
    expect(judge(HOST, "http", metadata!, { ...moved, location: "https://evil.example/.well-known/oauth-authorization-server" })).toMatch(/not the same path/);
    expect(judge(HOST, "http", metadata!, { ...moved, body: "moved" })).toMatch(/with a body/);
    expect(judge(HOST, "http", metadata!, { ...moved, hsts: HSTS })).toMatch(/HSTS over plain HTTP/);
    expect(judge(HOST, "other-https", metadata!, { ...moved, hsts: "max-age=300; includeSubDomains" })).toMatch(/no HSTS of a year/);
    expect(judge(HOST, "other-https", metadata!, { ...moved, hsts: "max-age=31536000" })).toMatch(/no HSTS of a year/);
    expect(judge(HOST, "http", credential!, { status: 403, location: null, hsts: null, body: "{}" })).toMatch(/without https_required/);
    expect(judge(HOST, "http", credential!, { ...moved })).toMatch(/not refused/);
    expect(judge(HOST, "canonical", probes("canonical")[0]!, { status: 0, location: null, hsts: null, body: "", error: "ECONNREFUSED" })).toMatch(/no answer \(ECONNREFUSED\)/);
  });
});

/** A local server that hands the production Worker each request as arriving at `origin`, as `wrangler dev --local-upstream` does. */
async function handing(origin: string): Promise<{ base: string; server: Server }> {
  const server = createServer((incoming, outgoing) => {
    const chunks: Buffer[] = [];
    incoming.on("data", (chunk: Buffer) => chunks.push(chunk)).on("end", async () => {
      const hop = new Set(["host", "connection", "keep-alive", "transfer-encoding", "content-length"]);
      const headers = Object.entries(incoming.headers).flatMap(([name, value]) => (typeof value === "string" && !hop.has(name) ? [[name, value] as [string, string]] : []));
      const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
      const answer = await production.fetch(new Request(`${origin}${incoming.url ?? "/"}`, { method: incoming.method ?? "GET", headers, ...(body ? { body } : {}) }), { DB: db, PEPPER });
      outgoing.writeHead(answer.status, Object.fromEntries(answer.headers));
      outgoing.end(Buffer.from(await answer.arrayBuffer()));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { base: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server };
}

async function check(args: string[]): Promise<{ code: number | null; report: { answers: unknown[]; problems: string[] } }> {
  const child = spawn(process.execPath, [SCRIPT, HOST, ...args], { stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  child.stdout.on("data", (data) => (stdout += data));
  const code = await new Promise<number | null>((resolve) => child.on("close", resolve));
  return { code, report: JSON.parse(stdout) as { answers: unknown[]; problems: string[] } };
}

describe("https-check.mjs", () => {
  it("passes when each base hands the Worker its address, and fails when they are all one plain address", async () => {
    const servers = await Promise.all([handing(`https://${HOST}`), handing(`http://${HOST}`), handing(`https://${HOST}:8443`), handing(`https://${HOST}.`), handing("http://127.0.0.1:8797")]);
    try {
      const [canonical, http, otherPort, dotted, loopback] = servers.map(({ base }) => base);
      const passed = await check(["--canonical", canonical!, "--http", http!, "--other-https", otherPort!, "--other-https", dotted!]);
      expect(passed).toMatchObject({ code: 0, report: { problems: [] } });
      expect(passed.report.answers).toHaveLength(9);
      const failed = await check(["--canonical", loopback!, "--http", loopback!, "--other-https", loopback!, "--other-https", loopback!]);
      expect(failed.code).toBe(1);
      expect(failed.report.problems.length).toBe(9);
    } finally {
      await Promise.all(servers.map(({ server }) => new Promise((resolve) => server.close(resolve))));
    }
  });

  it("refuses --self-signed for any base but 127.0.0.1", async () => {
    const child = spawn(process.execPath, [SCRIPT, HOST, "--canonical", `https://${HOST}`, "--self-signed"], { stdio: "ignore" });
    expect(await new Promise((resolve) => child.on("close", resolve))).toBe(2);
  });
});
