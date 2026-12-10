/**
 * The sync relay is off in production until it goes live: `wrangler.toml`'s top level sets no `SYNC_RELAY` (nor the `open` gate's
 * `SYNC_OPEN` and `LINK_OPEN`, which are off unless set: `openGate.test.ts`) and binds neither the
 * relay's D1 nor its bucket (wrangler would create them at the next deploy, or bind a database that doesn't exist), and without
 * them `/v1/sync/*` is an unknown path to the connector (404, its own answer) and the crons don't touch the relay's database. The
 * deploy scripts read the connector's database id from its own block, never the relay's, and a real deploy stops while wrangler's
 * reading of the top level would have it provision a resource or bind the relay to the connector's database (`resourceRules.ts`),
 * the relay's above all, however TOML spells it, and while the deploy would read another config than that wrangler.toml.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { inviteSpace, listFiles } from "@studium-autopilot/relay/testing";
import wranglerToml from "../wrangler.toml?raw";
import { DAILY_CRON } from "./app";
import type { D1Database } from "./d1Store";
import { relayStorage, RELAY_ORIGIN } from "./testingRelay";
import { base64url, INVITE, PEPPER, testDatabase } from "./testing";
import { bash, isolated, RUN_LIMIT_MS, SCRIPTS } from "./testingScripts";
import { topLevelBindings } from "./testingWorkerd";
import production from "./worker";

type WorkerEnv = Parameters<typeof production.fetch>[1];
let connector: { db: D1Database; dispose(): Promise<void> };
let relay: Awaited<ReturnType<typeof relayStorage>>;
beforeAll(async () => {
  [connector, relay] = await Promise.all([testDatabase(), relayStorage()]);
}, 120_000);
afterAll(() => Promise.all([connector?.dispose(), relay?.mf.dispose()]));

const envWith = (extra: Record<string, unknown>) => ({ DB: connector.db, RELAY: relay.db, SYNC: relay.r2, PEPPER: base64url(PEPPER), INVITE, ...extra }) as unknown as WorkerEnv;
const call = (env: WorkerEnv, path: string, init?: RequestInit) => production.fetch(new Request(`${RELAY_ORIGIN}${path}`, init), env);
const answer = async (response: Response) => ({ status: response.status, body: await response.text() });

describe("the relay's switch", () => {
  it("is unset in wrangler.toml, as are SYNC_OPEN and LINK_OPEN, whose top level binds neither the relay's D1 nor its bucket (wrangler's own reading)", async () => {
    const top = await topLevelBindings();
    for (const name of ["SYNC_RELAY", "SYNC_OPEN", "LINK_OPEN"]) {
      expect(top).toEqual({ d1: ["DB"], r2: ["TEXT"], vars: expect.not.arrayContaining([name]) });
      expect(wranglerToml).not.toMatch(new RegExp(`^\\s*${name}\\s*=`, "m"));
    }
    // The dev Worker's, which `wrangler dev --env dev` keeps local and nothing deploys, stay.
    expect(wranglerToml).toContain('[[env.dev.d1_databases]]\nbinding = "RELAY"');
    expect(wranglerToml).toContain('[[env.dev.r2_buckets]]\nbinding = "SYNC"');
  }, 120_000);

  it("off, /v1/sync/* gets the connector's 404 for an unknown path, and the relay sees nothing", async () => {
    const off = envWith({});
    const unknown = await answer(await call(off, "/v1/nothing"));
    expect(unknown.status).toBe(404);
    for (const [path, init] of [["/v1/sync/challenge", { method: "POST", body: '{"kind":"invite"}' }], ["/v1/sync/files", {}], ["/v1/sync/space", { method: "DELETE" }]] as const) {
      expect(await answer(await call(off, path, init)), path).toEqual(unknown);
    }
    expect(await answer(await call(envWith({ SYNC_RELAY: "true" }), "/v1/sync/files"))).toEqual(unknown);
    // As production runs today: no relay binding at all.
    expect(await answer(await call(envWith({ RELAY: undefined, SYNC: undefined }), "/v1/sync/files"))).toEqual(unknown);
    expect((await relay.db.prepare("SELECT count(*) AS n FROM relay_space").all<{ n: number }>()).results).toEqual([{ n: 0 }]);
  });

  it("on, answers its routes; without its D1 or bucket it answers 503", async () => {
    const on = envWith({ SYNC_RELAY: "on" });
    const fetch = (input: string, init?: RequestInit) => production.fetch(new Request(input, init), on);
    const member = await inviteSpace(fetch, RELAY_ORIGIN, INVITE);
    expect((await listFiles(fetch, RELAY_ORIGIN, member)).status).toBe(200);
    expect(await answer(await call(envWith({ SYNC_RELAY: "on", RELAY: undefined }), "/v1/sync/files"))).toEqual({ status: 503, body: '{"error":"relay_off"}' });
  });

  it("off, the crons leave the relay alone; on, they run its janitor and sweep after the connector's", async () => {
    const lines: string[] = [];
    const spy = vi.spyOn(console, "log").mockImplementation((line: unknown) => void lines.push(String(line)));
    try {
      for (const env of [envWith({}), envWith({ RELAY: undefined, SYNC: undefined }), envWith({ SYNC_RELAY: "on" })]) {
        const work: Promise<unknown>[] = [];
        await production.scheduled({ cron: DAILY_CRON }, env, { waitUntil: (promise) => void work.push(promise) });
        await Promise.all(work);
      }
    } finally {
      spy.mockRestore();
    }
    const relayed = lines.filter((line) => line.includes('"relay_cron"'));
    expect(relayed).toHaveLength(1);
    expect(JSON.parse(relayed[0] as string)).toMatchObject({ relay_cron: "daily", released: 0, stopped: false });
  });
});

describe("the deploy scripts and the relay's database", () => {
  const common = (script: string, env: Record<string, string> = {}) =>
    spawnSync(bash, ["-c", `source "${SCRIPTS}/phase3-common.sh" && ${script}`], { env: { ...isolated(process.cwd()), ...env }, encoding: "utf8", timeout: RUN_LIMIT_MS });
  // The deploy's folder, one below a folder of its own, where a test may put a config wrangler would find first.
  let outer = "";
  let folder = "";
  beforeAll(() => {
    outer = mkdtempSync(join(tmpdir(), "relay-guard-")).replaceAll("\\", "/");
    mkdirSync((folder = `${outer}/connector`));
  });
  afterAll(() => rmSync(outer, { recursive: true, force: true }));
  /**
   * `script` run as the deploy runs it, in a folder whose wrangler.toml is the committed one with `added` at its end, or the one
   * `added` makes of it; with `files` (paths from that folder) there until it ends.
   */
  const withToml = (added: string | ((toml: string) => string), script: string, files: Record<string, string> = {}) => {
    writeFileSync(join(folder, "wrangler.toml"), typeof added === "string" ? `${wranglerToml}${added}` : added(wranglerToml));
    const written = Object.entries(files).map(([path, text]) => {
      const at = join(folder, path);
      mkdirSync(dirname(at), { recursive: true });
      writeFileSync(at, text);
      return at;
    });
    try {
      return common(`cd "${folder}" && ${script}`);
    } finally {
      for (const at of written) rmSync(at, { force: true });
    }
  };
  /** `keys` at the top level, before its first table; with `block` (a committed block) taken out first. */
  const atTop =
    (keys: string, block?: RegExp) =>
    (toml: string): string => {
      const without = block ? toml.replace(block, "") : toml;
      if (without === toml && block) throw new Error(`no block ${block} in wrangler.toml`);
      return without.replace("send_metrics = false\n", `send_metrics = false\n${keys}\n`);
    };

  const connectorId = /binding = "DB"\ndatabase_name = "studium-autopilot-connector"\ndatabase_id = "([^"]+)"/.exec(wranglerToml)?.[1];
  const RELAY_BLOCK = (id: string | null) =>
    `\n[[d1_databases]]\nbinding = "RELAY"\ndatabase_name = "studium-autopilot-relay"\n${id === null ? "" : `database_id = "${id}"\n`}migrations_dir = "migrations/relay"\n`;
  const SYNC_BLOCK = '\n[[r2_buckets]]\nbinding = "SYNC"\nbucket_name = "studium-autopilot-sync"\njurisdiction = "eu"\n';
  const SWITCH_ON = '\n[vars]\nSYNC_RELAY = "on"\n';
  const REAL_ID = "22222222-2222-4222-8222-222222222222";
  const DB_BLOCK = /^\[\[d1_databases\]\]\nbinding = "DB"\n(?:.+\n)*?migrations_dir = "migrations"\n/m;
  const TEXT_BLOCK = /^\[\[r2_buckets\]\]\nbinding = "TEXT"\n(?:.+\n)*?jurisdiction = "eu"\n/m;
  // What resourceRules.ts says of each.
  const NO_RELAY_ID = /^D1 binding RELAY has no database's real id/m;
  const SYNC_BUCKET = /^R2 binding SYNC names the bucket studium-autopilot-sync, which wrangler would create/m;
  const SWITCH = /^the switch SYNC_RELAY is on without the relay's database/m;

  it("read and write the connector's id in its own block only, and find no relay database at the top level", () => {
    const ids = common('toml_id; echo "relay:$(toml_id RELAY)"; with_id "$(toml_id)" 11111111-1111-4111-8111-111111111111 < wrangler.toml | grep -c 11111111-1111');
    expect(ids.stdout.trim().split("\n"), ids.stderr).toEqual([connectorId, "relay:", "1"]);
    // The dev Worker's relay block keeps its own id.
    const rewritten = common('with_id "$(toml_id)" 11111111-1111-4111-8111-111111111111 < wrangler.toml | grep -A3 \'binding = "RELAY"\' | grep database_id');
    expect(rewritten.stdout.trim()).toBe('database_id = "00000000-0000-4000-8000-000000000002"');
    expect(withToml(RELAY_BLOCK(REAL_ID), "toml_id RELAY").stdout.trim()).toBe(REAL_ID);
  });

  // Each as wrangler reads it (`unstable_readConfig`, which resource-guard.mjs asks): the ways TOML spells the relay's bindings
  // and its switch, which a match of the file's text misses, and what a deploy would create beyond the relay.
  it.each<[string, string | ((toml: string) => string), RegExp]>([
    ["a relay database with the placeholder id", RELAY_BLOCK("00000000-0000-4000-8000-000000000000"), /^D1 binding RELAY has no database's real id \(00000000-/m],
    ["a relay database named without an id, after the [env.dev] sections", RELAY_BLOCK(null), /^D1 binding RELAY has no database's real id \(none\)/m],
    ["the relay's bucket alone", SYNC_BLOCK, SYNC_BUCKET],
    ["the switch on alone", SWITCH_ON, SWITCH],
    ["the switch on with the bucket and a placeholder database", `${RELAY_BLOCK("00000000-0000-4000-8000-000000000000")}${SYNC_BLOCK}${SWITCH_ON}`, NO_RELAY_ID],
    ["binding = 'RELAY' (a literal string)", "\n[[d1_databases]]\nbinding = 'RELAY'\ndatabase_name = 'studium-autopilot-relay'\n", NO_RELAY_ID],
    ['"binding" = "SYNC" (a quoted key)', '\n[[r2_buckets]]\n"binding" = "SYNC"\nbucket_name = "studium-autopilot-sync"\njurisdiction = "eu"\n', SYNC_BUCKET],
    [
      "the relay's bucket in an inline array",
      atTop('r2_buckets = [{ binding = "TEXT", bucket_name = "studium-autopilot-texts", jurisdiction = "eu" }, { binding = "SYNC", bucket_name = "studium-autopilot-sync", jurisdiction = "eu" }]', TEXT_BLOCK),
      SYNC_BUCKET,
    ],
    [
      "the relay's database in a multi-line inline array",
      atTop(
        `d1_databases = [\n  { binding = "DB", database_name = "studium-autopilot-connector", database_id = "${connectorId}", migrations_dir = "migrations" },\n  { binding = "RELAY", database_name = "studium-autopilot-relay", migrations_dir = "migrations/relay" },\n]`,
        DB_BLOCK,
      ),
      NO_RELAY_ID,
    ],
    ["[vars] with SYNC_RELAY = 'on'", "\n[vars]\nSYNC_RELAY = 'on'\n", SWITCH],
    ['[vars] with "SYNC_RELAY" = "on"', '\n[vars]\n"SYNC_RELAY" = "on"\n', SWITCH],
    ["vars.SYNC_RELAY = 'on' (a dotted key at the top)", atTop("vars.SYNC_RELAY = 'on'"), SWITCH],
    ["[[ r2_buckets ]] with spaces", '\n[[ r2_buckets ]]\nbinding = "SYNC"\nbucket_name = "studium-autopilot-sync"\njurisdiction = "eu"\n', SYNC_BUCKET],
    ['SYNC_RELAY="on" without spaces', '\n[vars]\nSYNC_RELAY="on"\n', SWITCH],
    ["vars = { SYNC_RELAY = \"on\" } (an inline table at the top)", atTop('vars = { SYNC_RELAY = "on" }'), SWITCH],
    [
      "the relay's bucket under another binding",
      '\n[[r2_buckets]]\nbinding = "FILES"\nbucket_name = "studium-autopilot-sync"\njurisdiction = "eu"\n',
      /^R2 binding FILES names the bucket studium-autopilot-sync, which wrangler would create/m,
    ],
    ["another database named without an id", '\n[[d1_databases]]\nbinding = "CACHE"\ndatabase_name = "studium-autopilot-cache"\n', /^D1 binding CACHE has no database's real id \(none\)/m],
    ["the text bucket's name outside the EU", '\n[[r2_buckets]]\nbinding = "MORE"\nbucket_name = "studium-autopilot-texts"\n', /^R2 binding MORE names studium-autopilot-texts without jurisdiction = "eu"/m],
    ["a KV namespace without an id", '\n[[kv_namespaces]]\nbinding = "CACHE"\n', /^kv_namespaces: the connector binds none/m],
    [
      "the relay's database with the connector's id, its bucket and the switch on",
      `${RELAY_BLOCK(connectorId ?? "")}${SYNC_BLOCK}${SWITCH_ON}`,
      /^D1 binding RELAY has the connector's database id \(DB's\)[^]*^R2 binding SYNC names the bucket studium-autopilot-sync[^]*^the switch SYNC_RELAY is on/m,
    ],
    [
      "the relay's database with the connector's id in capitals, its bucket and the switch on",
      `${RELAY_BLOCK((connectorId ?? "").toUpperCase())}${SYNC_BLOCK}${SWITCH_ON}`,
      /^D1 binding RELAY has the connector's database id \(DB's\)[^]*^R2 binding SYNC names the bucket studium-autopilot-sync[^]*^the switch SYNC_RELAY is on/m,
    ],
  ])(
    "stop a real deploy at %s",
    (_, added, refusal) => {
      const run = withToml(added, "relay_guard; echo went-on");
      expect([run.status, run.stdout.trim()], run.stderr).toEqual([1, ""]);
      expect(run.stderr).toMatch(refusal);
      expect(run.stderr).toMatch(/\nSTOPPED: wrangler.toml's top level would have the deploy provision a Cloudflare resource or bind the wrong one \(above\): .*docs\/relay.md › Going live\n$/);
    },
    RUN_LIMIT_MS,
  );

  it.each<[string, string | ((toml: string) => string)]>([
    ["the committed wrangler.toml", ""],
    ["the relay live: its database's id, its bucket, the switch on", `${RELAY_BLOCK(REAL_ID)}${SYNC_BLOCK}${SWITCH_ON}`],
    // The committed file ends in [env.dev.vars].
    ["the switch on for the dev Worker only", 'SYNC_RELAY = "on"\n'],
    ["the switch in a comment", '\n# SYNC_RELAY = "on"\n'],
    ["the connector's database with the placeholder, as the rollback leaves it for step 1", (toml) => toml.replace(`"${connectorId}"`, '"00000000-0000-4000-8000-000000000000"')],
  ])(
    "let a deploy go on with %s",
    (_, added) => {
      const run = withToml(added, "relay_guard; echo went-on");
      expect([run.status, run.stdout.trim(), run.stderr]).toEqual([0, "went-on", ""]);
    },
    RUN_LIMIT_MS,
  );

  it(
    "stop a real deploy at a wrangler.toml wrangler can't read",
    () => {
      const run = withToml('\n[vars]\nSYNC_RELAY = "on"\n[vars]\n', "relay_guard; echo went-on");
      expect([run.status, run.stdout.trim()], run.stderr).toEqual([1, ""]);
      expect(run.stderr).toMatch(/^wrangler can't read the config: .*\nSTOPPED: wrangler can't read the config \(above\): fix it, the deploy reads it the same way\n$/);
    },
    RUN_LIMIT_MS,
  );

  // The relay's bindings in a config that `wrangler deploy --env=""` in that folder reads instead of its wrangler.toml, which the
  // guard's rule, the commit check and the D1 id the deploy writes never see.
  const RELAY_JSON = JSON.stringify({
    name: "studium-autopilot-connector",
    main: "src/worker.ts",
    compatibility_date: "2025-01-01",
    d1_databases: [{ binding: "RELAY", database_name: "studium-autopilot-relay" }],
    r2_buckets: [{ binding: "SYNC", bucket_name: "studium-autopilot-sync" }],
  });
  it.each<[string, Record<string, string>, RegExp]>([
    ["a wrangler.jsonc beside wrangler.toml", { "wrangler.jsonc": RELAY_JSON }, /^wrangler deploy would read \S*connector[\\/]wrangler\.jsonc, not /m],
    ["a wrangler.json one folder up", { "../wrangler.json": RELAY_JSON }, /^wrangler deploy would read \S*relay-guard-\w+[\\/]wrangler\.json, not /m],
    [
      "a build tool's redirect (.wrangler/deploy/config.json)",
      { ".wrangler/deploy/config.json": '{ "configPath": "../../dist/wrangler.json" }', "dist/wrangler.json": RELAY_JSON },
      /^wrangler deploy would read \S*dist[\\/]wrangler\.json, redirected from \S*connector[\\/]wrangler\.toml by \.wrangler\/deploy\/config\.json, not /m,
    ],
  ])(
    "stop a real deploy at %s",
    (_, files, read) => {
      const run = withToml("", "relay_guard; echo went-on", files);
      expect([run.status, run.stdout.trim()], run.stderr).toEqual([1, ""]);
      expect(run.stderr).toMatch(read);
      expect(run.stderr).toMatch(/\nSTOPPED: the deploy would read another config than wrangler.toml \(above\), which nothing here checks: remove it\n$/);
    },
    RUN_LIMIT_MS,
  );

  it(
    "read the top level whatever CLOUDFLARE_ENV says, and unset it for wrangler",
    () => {
      const relayAndEnv = `${RELAY_BLOCK(null)}\n[env.production]\nname = "studium-autopilot-production"\n`;
      const run = withToml(relayAndEnv, "export CLOUDFLARE_ENV=production; relay_guard; echo went-on");
      expect([run.status, run.stdout.trim()], run.stderr).toEqual([1, ""]);
      expect(run.stderr).toMatch(NO_RELAY_ID);
      expect(common('echo "${CLOUDFLARE_ENV-unset}"', { CLOUDFLARE_ENV: "production" }).stdout.trim()).toBe("unset");
    },
    RUN_LIMIT_MS,
  );

  it("cover every kind of binding wrangler provisions", async () => {
    const { PROVISIONED } = await import("../scripts/resourceRules");
    const cli = readFileSync(fileURLToPath(new URL("../../../node_modules/wrangler/wrangler-dist/cli.js", import.meta.url)), "utf8");
    expect([...cli.matchAll(/configField: "(\w+)"/g)].map((field) => field[1]).sort()).toEqual([...PROVISIONED].sort());
  });

  it("check a real deploy before wrangler is asked anything of the account, and leave a dry run alone", () => {
    const script = readFileSync(`${SCRIPTS}/deploy-phase3.sh`, "utf8");
    const check = script.split("\n").find((line) => line.includes("relay_guard")) ?? "";
    expect(check).toBe('[ -n "$dry" ] || relay_guard');
    expect(script.indexOf(check)).toBeLessThan(script.indexOf("wrangler whoami"));
    // A redirect in the connector's .wrangler is gone before the check, as it is at the deploy.
    expect(script.indexOf("\nrm -rf .wrangler\n")).toBeLessThan(script.indexOf(check));
    // And again right before the deploy, after the wait for the zone: nothing but the way back's read between them.
    const deploy = script.indexOf('wrangler deploy --env="" >');
    const before = script.slice(script.lastIndexOf("\n  relay_guard\n", deploy), deploy).split("\n").filter((line) => line.trim() && !line.trim().startsWith("#"));
    expect(before).toEqual(["  relay_guard", "  way_back_read"]);
    // The script's own line, run as the script runs it, on a relay named without its id: a real deploy stops, a dry run goes on.
    const run = (dry: string) => withToml(RELAY_BLOCK("00000000-0000-4000-8000-000000000000"), `dry=${dry}; ${check}; echo went-on`);
    expect(run("").status).toBe(1);
    expect(run("1").stdout.trim()).toBe("went-on");
  });
});
