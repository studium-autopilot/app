/**
 * The deploy script's Cloudflare helpers (`scripts/cf-*.mjs`) against a stand-in for Cloudflare's API on 127.0.0.1, with a
 * throwaway wrangler login (a fake OAuth token in a config folder of its own): what each answer becomes, which requests go out,
 * that they carry the login's token, and that the token is never printed. `deploy-phase3.sh` stops on these answers
 * (docs/connector.md › Deploying). Each run starts wrangler once for the token, so a test takes a second or two.
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { isolated, TEST_LIMIT_MS } from "./testingScripts";

vi.setConfig({ testTimeout: TEST_LIMIT_MS });

const SCRIPTS = join(dirname(fileURLToPath(import.meta.url)), "..", "scripts");
const TOKEN = "fake-oauth-token-for-these-tests";
const ACCOUNT = "account-of-these-tests";
const WORKER = "studium-autopilot-connector";

type Answer = { status: number; body?: unknown };
type Route = (method: string, path: string) => Answer | undefined;
type Run = { code: number | null; stdout: string; stderr: string; requests: { method: string; path: string; bearer: boolean }[] };
const ok = (result: unknown): Answer => ({ status: 200, body: { success: true, errors: [], messages: [], result } });
const fail = (status: number, code: number, message: string): Answer => ({ status, body: { success: false, errors: [{ code, message }], messages: [], result: null } });

let home = "";
beforeAll(() => {
  home = mkdtempSync(join(tmpdir(), "cf-scripts-"));
  mkdirSync(join(home, ".wrangler", "config"), { recursive: true });
  const login = [`oauth_token = "${TOKEN}"`, `expiration_time = "2099-01-01T00:00:00.000Z"`, `refresh_token = "fake-refresh"`, `scopes = ["account:read"]`];
  writeFileSync(join(home, ".wrangler", "config", "default.toml"), `${login.join("\n")}\n`);
});
afterAll(() => rmSync(home, { recursive: true, force: true }));

/** scripts/<script> <args> against an API that answers with `route` (Cloudflare's 404 for anything else), logged in from `login`. */
async function run(script: string, args: string[], route: Route, login = home): Promise<Run> {
  const requests: Run["requests"] = [];
  const server = createServer((request, response) => {
    const path = (request.url ?? "").replace(/^\/client\/v4/, "");
    requests.push({ method: request.method ?? "", path, bearer: request.headers.authorization === `Bearer ${TOKEN}` });
    const answer = route(request.method ?? "", path) ?? fail(404, 7000, "No route for that URI");
    response.writeHead(answer.status, { "content-type": "application/json" });
    response.end(answer.body === undefined ? "" : JSON.stringify(answer.body));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const env = { ...isolated(login, `http://127.0.0.1:${(server.address() as AddressInfo).port}/client/v4`), CLOUDFLARE_ACCOUNT_ID: ACCOUNT };
  const child = spawn(process.execPath, [join(SCRIPTS, script), ...args], { env, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (data) => (stdout += data));
  child.stderr.on("data", (data) => (stderr += data));
  const code = await new Promise<number | null>((resolve) => child.on("close", resolve));
  await new Promise((resolve) => server.close(resolve));
  expect(`${stdout}${stderr}`).not.toContain(TOKEN);
  expect(requests.every((request) => request.bearer)).toBe(true);
  return { code, stdout: stdout.trim(), stderr, requests };
}

const at = (path: string, answer: Answer): Route => (_method, asked) => (asked.split("?")[0] === path ? answer : undefined);

describe("cf-read.mjs", () => {
  const SUBDOMAIN = `/accounts/${ACCOUNT}/workers/subdomain`;
  const SWITCHES = `/accounts/${ACCOUNT}/workers/scripts/${WORKER}/subdomain`;

  it("names the account's workers.dev subdomain, and reads Cloudflare's 10007 as none, as wrangler does", async () => {
    const [there, none] = await Promise.all([
      run("cf-read.mjs", ["subdomain"], at(SUBDOMAIN, ok({ subdomain: "example" }))),
      run("cf-read.mjs", ["subdomain"], at(SUBDOMAIN, fail(404, 10007, "You do not have a workers.dev subdomain."))),
    ]);
    expect(there).toMatchObject({ code: 0, stdout: '{"subdomain":"example"}' });
    expect(none).toMatchObject({ code: 0, stdout: '{"missing":true}' });
    expect(none.requests.map((request) => `${request.method} ${request.path}`)).toEqual([`GET ${SUBDOMAIN}`]);
  });

  it("stops in one line without a login, and asks nothing", async () => {
    const empty = mkdtempSync(join(tmpdir(), "cf-scripts-no-login-"));
    try {
      const result = await run("cf-read.mjs", ["subdomain"], () => ok({ subdomain: "example" }), empty);
      // Not Node's report of the failed child, which would carry the child's stdout.
      expect(result).toMatchObject({ code: 1, stdout: "", stderr: "wrangler auth token gave no OAuth token (wrangler login)\n", requests: [] });
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  });

  it("stops on any other refusal with Cloudflare's code, and answers nothing", async () => {
    const refused = await run("cf-read.mjs", ["subdomain"], () => fail(403, 10000, "Authentication error"));
    expect(refused).toMatchObject({ code: 1, stdout: "" });
    expect(refused.stderr).toContain("HTTP 403, 10000 Authentication error");
  });

  it("reads the Worker's own workers.dev and preview switches, and a Worker that isn't there as missing", async () => {
    const [off, on, gone] = await Promise.all([
      run("cf-read.mjs", ["workers-dev", WORKER], at(SWITCHES, ok({ enabled: false, previews_enabled: false }))),
      run("cf-read.mjs", ["workers-dev", WORKER], at(SWITCHES, ok({ enabled: true, previews_enabled: false }))),
      run("cf-read.mjs", ["workers-dev", WORKER], at(SWITCHES, fail(404, 10007, "This Worker does not exist on your account."))),
    ]);
    expect(off).toMatchObject({ code: 0, stdout: '{"enabled":false,"previews_enabled":false}' });
    expect(on.stdout).toBe('{"enabled":true,"previews_enabled":false}');
    expect(gone).toMatchObject({ code: 0, stdout: '{"missing":true}' });
    expect([...off.requests, ...on.requests, ...gone.requests].every((request) => request.method === "GET")).toBe(true);
  });

  it("names a custom domain's own production and preview switches, which step 3 checks", async () => {
    const HOST = "mcp.example.test";
    const entry = { id: "dom-1", zone_id: "zone-1", zone_name: "example.test", hostname: HOST, service: WORKER, environment: "production", cert_id: "cert-1", enabled: true, previews_enabled: true };
    const result = await run("cf-read.mjs", ["domain", HOST], at(`/accounts/${ACCOUNT}/workers/domains`, ok([entry])));
    expect(result.code).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual([{ hostname: HOST, service: WORKER, environment: "production", zone_name: "example.test", enabled: true, previews_enabled: true }]);
    expect(result.requests.map((request) => `${request.method} ${request.path}`)).toEqual([`GET /accounts/${ACCOUNT}/workers/domains?hostname=${HOST}`]);
  });
});

describe("cf-detach.mjs", () => {
  const HOST = "mcp.example.test";
  const LIST = `/accounts/${ACCOUNT}/workers/domains`;
  type Domain = { id: string; hostname: string; service: string };
  const entry = (id: string, hostname: string, service: string): Domain => ({ id, hostname, service });
  const DETACHED: Answer = { status: 200, body: { success: true, errors: [], messages: [] } };
  /** Cloudflare's custom domains: listed by hostname, detached by id with `detach`'s answer (a 2xx removes it unless `stays`). */
  const domains = (start: Domain[], detach: Answer = DETACHED, stays = false): Route => {
    let list = [...start];
    return (method, path) => {
      const [bare = "", query = ""] = path.split("?");
      if (method === "GET" && bare === LIST) return ok(list.filter((domain) => domain.hostname === new URLSearchParams(query).get("hostname")));
      if (method !== "DELETE" || !bare.startsWith(`${LIST}/`)) return undefined;
      if (detach.status < 300 && !stays) list = list.filter((domain) => domain.id !== decodeURIComponent(bare.slice(LIST.length + 1)));
      return detach;
    };
  };
  const asked = (result: Run) => result.requests.map((request) => `${request.method} ${request.path.split("?")[0]}`);

  it("detaches the Worker's own domain on the hostname and no other, then reads the list again", async () => {
    const start = [entry("ours", HOST, WORKER), entry("theirs", HOST, "another-worker"), entry("elsewhere", "other.example.test", WORKER)];
    // Detach Worker Domain answers as documented, or without a body.
    const [result, bodiless] = await Promise.all([
      run("cf-detach.mjs", [HOST, WORKER], domains(start)),
      run("cf-detach.mjs", [HOST, WORKER], domains([entry("ours", HOST, WORKER)], { status: 200 })),
    ]);
    expect(result).toMatchObject({ code: 0, stdout: '{"detached":1}' });
    expect(asked(result)).toEqual([`GET ${LIST}`, `DELETE ${LIST}/ours`, `GET ${LIST}`]);
    expect(bodiless).toMatchObject({ code: 0, stdout: '{"detached":1}' });
  });

  it("detaches nothing when the hostname is none of the Worker's domains, so a rerun goes on", async () => {
    const result = await run("cf-detach.mjs", [HOST, WORKER], domains([entry("theirs", HOST, "another-worker")]));
    expect(result).toMatchObject({ code: 0, stdout: '{"detached":0}' });
    expect(asked(result)).toEqual([`GET ${LIST}`, `GET ${LIST}`]);
  });

  it("stops when Cloudflare refuses the detach, when the domain is still listed afterwards, or when the list can't be read", async () => {
    const ours = [entry("ours", HOST, WORKER)];
    const [refused, stays, unreadable] = await Promise.all([
      run("cf-detach.mjs", [HOST, WORKER], domains(ours, fail(403, 10000, "Authentication error"))),
      run("cf-detach.mjs", [HOST, WORKER], domains(ours, DETACHED, true)),
      run("cf-detach.mjs", [HOST, WORKER], () => fail(403, 10000, "Authentication error")),
    ]);
    expect(refused).toMatchObject({ code: 1, stdout: "" });
    expect(refused.stderr).toContain(`DELETE ${LIST}/ours: HTTP 403, 10000 Authentication error`);
    expect(asked(refused)).toEqual([`GET ${LIST}`, `DELETE ${LIST}/ours`]);
    expect(stays).toMatchObject({ code: 1, stdout: "" });
    expect(stays.stderr).toContain(`${HOST} is still ${WORKER}'s custom domain after the detach`);
    expect(unreadable).toMatchObject({ code: 1, stdout: "" });
    expect(asked(unreadable)).toEqual([`GET ${LIST}`]);
  });
});
