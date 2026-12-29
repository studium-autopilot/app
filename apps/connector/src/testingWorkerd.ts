/**
 * Test support, imported only by tests: the production Worker as Cloudflare runs it, in workerd. Wrangler builds it
 * (`wrangler deploy --dry-run --env=""`, the bundle `deploy-phase3.sh` uploads) and derives its Miniflare options from
 * `wrangler.toml`'s top level as `wrangler dev` does (`unstable_getMiniflareWorkerOptions`): the same main module,
 * compatibility date and flags, D1, `send_email`, version metadata and crons, and the text packs' R2 bucket. The sync relay's D1
 * and bucket, which the top level names only once the relay is live (docs/relay.md › Going live), are added here, so the Worker
 * runs as it will then. Both D1 databases are in memory with every migration applied;
 * each secret production has gets a test value; every outbound `fetch` goes to the given handler, so nothing leaves the machine.
 * Wrangler runs without any login and reaches no Cloudflare API (`isolated`).
 */
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { convertV4MiniflareOptions, Miniflare } from "miniflare";
import { base64url, INVITE, PEPPER } from "./testing";
import { isolated } from "./testingScripts";

const CONNECTOR = join(dirname(fileURLToPath(import.meta.url)), "..");
const WRANGLER = join(CONNECTOR, "..", "..", "node_modules", "wrangler", "bin", "wrangler.js");

/** Test values for production's Worker secrets (`Env` in app.ts); none of them is real. */
export const SECRETS = { PEPPER: base64url(PEPPER), INVITE, ALERT_TO: "connector-alerts-test@example.com" } as const;

export interface Production {
  /** An HTTP request into workerd; the Worker sees `url` as it is, the production host included. No redirect is followed. */
  fetch(url: string, init?: RequestInit): Promise<Response>;
  /** Where workerd listens on this machine, for a client that needs a connection of its own (a WebSocket). */
  address(): Promise<URL>;
  /** Runs the scheduled handler for `cron`, as Cloudflare does at that time, and its work under `waitUntil`: workerd's outcome. */
  scheduled(cron: string): Promise<string>;
  /** `wrangler.toml`'s crons. */
  readonly crons: readonly string[];
  /** The Worker's console lines and workerd's own (a request cancelled as hung, an uncaught error). */
  readonly logs: string[];
  /** A D1 database by its binding, for a test that moves a row in time as the hours would. */
  database(binding: string): ReturnType<Miniflare["getD1Database"]>;
  dispose(): Promise<void>;
}

/** A log line's JSON object (the Worker's structured lines), or null for any other line. */
export const entryOf = (line: string): Record<string, unknown> | null => {
  try {
    const parsed: unknown = JSON.parse(line);
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};
/** What must never be in the log: workerd cancelling or failing a request, an alert, a health problem, a mail not sent. */
export const alarms = (lines: readonly string[]) =>
  lines.filter((line) => {
    const entry = entryOf(line);
    if (entry === null) return /hung|uncaught|different request context|error/i.test(line);
    return "alert" in entry || "health" in entry || ("alert_mail" in entry && entry.alert_mail !== "sent");
  });

/** `wrangler deploy --dry-run --env="" --outdir`, isolated from every login and from Cloudflare: the bundle's path. */
async function dryRunBundle(home: string): Promise<string> {
  const out = join(home, "bundle");
  const env = { ...isolated(home), WRANGLER_HIDE_BANNER: "true", WRANGLER_LOG_PATH: join(home, "logs") };
  const child = spawn(process.execPath, [WRANGLER, "deploy", "--dry-run", "--env=", "--outdir", out], {
    cwd: CONNECTOR,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (data) => (output += data));
  child.stderr.on("data", (data) => (output += data));
  const code = await new Promise<number | null>((resolve) => child.on("close", resolve));
  if (code !== 0 || !output.includes("--dry-run: exiting now."))
    throw new Error(`wrangler's dry run failed (exit ${code}):\n${output}`);
  const bundle = readdirSync(out).find((name) => name.endsWith(".js"));
  if (!bundle) throw new Error(`no bundle in ${out}`);
  return join(out, bundle);
}

/** Wrangler's own reading of the config, with its log in `home` and no metrics. */
async function wranglerReading(home: string) {
  const saved = { log: process.env.WRANGLER_LOG_PATH, metrics: process.env.WRANGLER_SEND_METRICS };
  Object.assign(process.env, { WRANGLER_LOG_PATH: join(home, "logs"), WRANGLER_SEND_METRICS: "false" });
  try {
    const wrangler = await import("wrangler");
    const { workerOptions } = wrangler.unstable_getMiniflareWorkerOptions(join(CONNECTOR, "wrangler.toml"));
    const migrationsOf = (folder: string) =>
      readdirSync(folder)
        .filter((name) => name.endsWith(".sql"))
        .sort()
        .map((name) => wrangler.unstable_splitSqlQuery(readFileSync(join(folder, name), "utf8")));
    return {
      workerOptions,
      migrated: {
        DB: migrationsOf(join(CONNECTOR, "migrations")),
        RELAY: migrationsOf(join(CONNECTOR, "migrations", "relay")),
      },
    };
  } finally {
    for (const [name, value] of [
      ["WRANGLER_LOG_PATH", saved.log],
      ["WRANGLER_SEND_METRICS", saved.metrics],
    ] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

/** The names `wrangler.toml`'s top level binds, as wrangler reads them for a deploy: D1, R2 and the variables. */
export async function topLevelBindings(): Promise<{ d1: string[]; r2: string[]; vars: string[] }> {
  const home = mkdtempSync(join(tmpdir(), "wrangler-reading-"));
  try {
    const { workerOptions } = await wranglerReading(home);
    const names = (bound: unknown) => Object.keys((bound as Record<string, unknown> | undefined) ?? {}).sort();
    return {
      d1: names(workerOptions.d1Databases),
      r2: names(workerOptions.r2Buckets),
      vars: names(workerOptions.bindings),
    };
  } finally {
    rmSync(home, { recursive: true, force: true, maxRetries: 5 });
  }
}

/** `vars` are the Worker's variables beyond production's (the sync relay's switch, `SYNC_RELAY`). */
export async function startProduction(
  outbound: (request: Request) => Promise<Response>,
  vars: Record<string, string> = {},
): Promise<Production> {
  const home = mkdtempSync(join(tmpdir(), "workerd-production-"));
  const logs: string[] = [];
  let mf: Miniflare | null = null;
  let crons: readonly string[];
  try {
    const [scriptPath, { workerOptions, migrated }] = await Promise.all([dryRunBundle(home), wranglerReading(home)]);
    crons = (workerOptions.cronTriggers as string[] | undefined) ?? [];
    // How wrangler would find modules beside the main one; its bundle is a single module, so there are none to find.
    const { modulesRules: _modulesRules, ...bound } = workerOptions;
    mf = new Miniflare(
      convertV4MiniflareOptions({
        ...bound,
        modules: true,
        scriptPath,
        // As wrangler dev sets it: a module named with "../" (relative to the working folder) stops workerd from starting.
        modulesRoot: dirname(scriptPath),
        // The live channel's hubs, which the top level names with the relay too; Miniflare knows no jurisdictions.
        durableObjects: { LIVE: { className: "SyncSpace", useSQLite: true } },
        bindings: { ...(bound.bindings as Record<string, unknown> | undefined), ...SECRETS, LIVE_IN: "local", ...vars },
        // The relay's bucket and database, which wrangler.toml's top level names only once the relay is live.
        r2Buckets: ["TEXT", "SYNC"],
        d1Databases: { ...(bound.d1Databases as Record<string, unknown> | undefined), RELAY: "relay-test" },
        outboundService: outbound,
        handleStructuredLogs: (log) => void logs.push(log.message),
      }),
    );
    await mf.ready;
    // Each migration as one batch, in order, as `wrangler d1 migrations apply --local` runs them.
    for (const [binding, migrations] of Object.entries(migrated)) {
      const db = await mf.getD1Database(binding);
      for (const statements of migrations) await db.batch(statements.map((sql) => db.prepare(sql)));
    }
  } catch (error) {
    // A Miniflare that failed to start rejects its disposal with the same error.
    await mf?.dispose().catch(() => undefined);
    rmSync(home, { recursive: true, force: true, maxRetries: 5 });
    throw new Error(
      `the production Worker didn't start in workerd: ${String(error)}${logs.length ? `\nworkerd: ${logs.join("\n")}` : ""}`,
      { cause: error },
    );
  }
  const started = mf;
  return {
    fetch: async (url, init) =>
      (await started.dispatchFetch(url, { redirect: "manual", ...(init as object) })) as unknown as Response,
    async scheduled(cron) {
      const worker = (await started.getWorker()) as unknown as {
        scheduled(options: { cron: string }): Promise<{ outcome: string }>;
      };
      return (await worker.scheduled({ cron })).outcome;
    },
    crons,
    logs,
    database: (binding) => started.getD1Database(binding),
    address: () => started.ready,
    async dispose() {
      await started.dispose();
      rmSync(home, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}
