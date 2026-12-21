#!/usr/bin/env node
/**
 * Backs up and restores the two PC-only release artifacts to a private Cloudflare R2 bucket (`docs/release.md`):
 *   - `artifacts/builds/` (`releases.jsonl` and `runtime-*.json` build records)
 *   - `%LOCALAPPDATA%\studium-autopilot\update-site` (`public/` and `signatures/`, the live Cloudflare Pages OTA mirror)
 *
 *   node scripts/release-backup.mjs push [--if-configured] <records dir> <site dir>
 *   node scripts/release-backup.mjs verify <records dir> <site dir>
 *   node scripts/release-backup.mjs pull [--force] <records dir> <site dir>
 *   node scripts/release-backup.mjs status <records dir> <site dir>
 *
 * Strictly allowlisted (`scripts/release-backup-safety.mjs`): only the ledger, runtime build records, OTA public files and
 * public manifest signatures are ever read or written. Private keys (`~/.studium-autopilot/`), symlinks/junctions and any
 * secret-like filenames are refused. Blobs are stored content-addressed under `objects/<sha256>` so an interrupted push can
 * never corrupt the previous manifest's recovery generation.
 *
 * Bucket name comes from `SA_BACKUP_BUCKET` or `~/.studium-autopilot/backup.json` (`{ "bucket": "<name>" }`). Cloudflare auth
 * uses wrangler's own OAuth login or `~/.studium-autopilot/cloudflare.env` (same contract as `scripts/update-pages.sh`).
 */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertNotSymlink,
  assertSafeRestorePath,
  collectLocal,
  keyProblem,
  localPathFor,
  sha256File,
} from "./release-backup-safety.mjs";

export { collectLocal, keyProblem, localPathFor } from "./release-backup-safety.mjs";

const MANIFEST_KEY = "manifest.json";
const SHA256_RE = /^[0-9a-f]{64}$/;
const BUCKET_RE = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/;

export const objectKeyFor = (sha256) => `objects/${sha256}`;

/** Reads `SA_BACKUP_BUCKET` or `~/.studium-autopilot/backup.json`; returns null when backup isn't configured yet. */
export function readBackupConfig(env = process.env, home = homedir()) {
  const fromEnv = env.SA_BACKUP_BUCKET?.trim();
  if (fromEnv) {
    if (!BUCKET_RE.test(fromEnv))
      throw new Error(`release backup: invalid bucket name "${fromEnv}" in SA_BACKUP_BUCKET`);
    return { bucket: fromEnv };
  }
  const file = join(home, ".studium-autopilot", "backup.json");
  if (!existsSync(file)) return null;
  const parsed = JSON.parse(readFileSync(file, "utf8"));
  const bucket = typeof parsed?.bucket === "string" ? parsed.bucket.trim() : "";
  if (!bucket || !BUCKET_RE.test(bucket)) {
    throw new Error(`release backup: invalid bucket name "${bucket}" in ${file}`);
  }
  return { bucket };
}

/** Reads optional `~/.studium-autopilot/cloudflare.env` without sourcing (same rules as `update-pages.sh`). */
function readCloudflareEnv(home = homedir()) {
  const file = join(home, ".studium-autopilot", "cloudflare.env");
  if (!existsSync(file)) return {};
  const values = {};
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = /^(?:export\s+)?(CLOUDFLARE_API_TOKEN|CLOUDFLARE_ACCOUNT_ID)=(.*)$/.exec(line.trim());
    if (match) values[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
  }
  if (!values.CLOUDFLARE_API_TOKEN || !values.CLOUDFLARE_ACCOUNT_ID) {
    throw new Error(`release backup: ${file} must define both CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID`);
  }
  return values;
}

/** Resolves the local JS entrypoint for `wrangler` (run through `process.execPath`, never a `.cmd` shim on Windows). */
export function resolveWranglerEntry(repoDir = dirname(dirname(fileURLToPath(import.meta.url)))) {
  const entry = join(repoDir, "node_modules", "wrangler", "bin", "wrangler.js");
  if (!existsSync(entry)) throw new Error("release backup: node_modules/wrangler is not installed (run npm ci)");
  return entry;
}

/** Default R2 store backed by the repo's pinned `wrangler` JS entrypoint (`--remote` always). */
export function createWranglerStore(
  bucket,
  { repoDir = dirname(dirname(fileURLToPath(import.meta.url))), home = homedir() } = {},
) {
  const cf = readCloudflareEnv(home);
  const entry = resolveWranglerEntry(repoDir);
  const env = { ...process.env, WRANGLER_SEND_METRICS: "false" };
  delete env.CLOUDFLARE_API_TOKEN;
  delete env.CLOUDFLARE_API_KEY;
  delete env.CLOUDFLARE_EMAIL;
  Object.assign(env, cf);
  const run = (args) =>
    execFileSync(process.execPath, [entry, ...args], { env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  return {
    putFile(key, filePath) {
      run(["r2", "object", "put", `${bucket}/${key}`, "--file", filePath, "--remote"]);
    },
    getFile(key, destPath) {
      mkdirSync(dirname(destPath), { recursive: true });
      try {
        run(["r2", "object", "get", `${bucket}/${key}`, "--file", destPath, "--remote"]);
        return true;
      } catch (error) {
        const text = `${error.stderr ?? ""}\n${error.message ?? ""}`;
        if (/not found|NoSuchKey|specified key does not exist|404/i.test(text)) return false;
        throw error;
      }
    },
  };
}

function readRemoteManifest(store) {
  const scratch = mkdtempSync(join(tmpdir(), "sa-backup-manifest-"));
  try {
    const dest = join(scratch, MANIFEST_KEY);
    if (!store.getFile(MANIFEST_KEY, dest)) return null;
    const parsed = JSON.parse(readFileSync(dest, "utf8"));
    if (parsed?.version !== 1 || typeof parsed.files !== "object" || parsed.files === null) {
      throw new Error("release backup: remote manifest.json has an unexpected shape");
    }
    return parsed;
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

function blobKeyForMeta(key, meta) {
  if (!meta || typeof meta.sha256 !== "string" || !SHA256_RE.test(meta.sha256)) {
    throw new Error(`release backup: remote manifest has invalid sha256 for ${key}`);
  }
  if (!Number.isInteger(meta.bytes) || meta.bytes < 0) {
    throw new Error(`release backup: remote manifest has invalid byte size for ${key}`);
  }
  return objectKeyFor(meta.sha256);
}

/**
 * Uploads only missing content-addressed blobs (`objects/<sha256>`), then updates remote `manifest.json` last.
 * Never overwrites or deletes blobs referenced by the previous manifest, so an interrupted push keeps the last backup intact.
 */
export function pushBackup({ recordsDir, siteDir, store, now = () => new Date().toISOString() }) {
  const local = collectLocal(recordsDir, siteDir);
  if (local.size === 0) throw new Error("release backup: found no release records or update-site files to back up");
  const remote = readRemoteManifest(store);
  const knownBlobs = new Set(
    Object.values(remote?.files ?? {})
      .map((meta) => (typeof meta?.sha256 === "string" && SHA256_RE.test(meta.sha256) ? meta.sha256 : null))
      .filter(Boolean),
  );
  let uploaded = 0;
  let skipped = 0;
  const manifestFiles = {};
  for (const key of [...local.keys()].sort()) {
    const entry = local.get(key);
    manifestFiles[key] = { sha256: entry.sha256, bytes: entry.bytes, object: objectKeyFor(entry.sha256) };
    if (knownBlobs.has(entry.sha256)) {
      skipped++;
    } else {
      store.putFile(objectKeyFor(entry.sha256), entry.path);
      knownBlobs.add(entry.sha256);
      uploaded++;
    }
  }
  const manifest = { version: 1, updatedAt: now(), files: manifestFiles };
  const scratch = mkdtempSync(join(tmpdir(), "sa-backup-push-"));
  try {
    const file = join(scratch, MANIFEST_KEY);
    writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
    store.putFile(MANIFEST_KEY, file);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  return { total: local.size, uploaded, skipped, updatedAt: manifest.updatedAt };
}

/** Compares remote `manifest.json` against local files; returns any missing, extra or changed keys. */
export function verifyBackup({ recordsDir, siteDir, store }) {
  const remote = readRemoteManifest(store);
  if (!remote) return { ok: false, reason: "no remote manifest.json in bucket", missing: [], extra: [], changed: [] };
  const local = collectLocal(recordsDir, siteDir);
  const missing = [];
  const changed = [];
  for (const [key, meta] of Object.entries(remote.files)) {
    const problem = keyProblem(key);
    if (problem) throw new Error(`release backup: remote manifest contains ${problem}`);
    blobKeyForMeta(key, meta);
    const entry = local.get(key);
    if (!entry) missing.push(key);
    else if (entry.sha256 !== meta.sha256 || entry.bytes !== meta.bytes) changed.push(key);
  }
  const extra = [...local.keys()].filter((key) => !(key in remote.files)).sort();
  const ok = missing.length === 0 && changed.length === 0 && extra.length === 0;
  return {
    ok,
    updatedAt: remote.updatedAt,
    total: Object.keys(remote.files).length,
    missing: missing.sort(),
    changed: changed.sort(),
    extra,
  };
}

/** Restores all files from remote `manifest.json` after verifying every key, destination path, and SHA-256 in staging first. */
export function pullBackup({ recordsDir, siteDir, store, force = false }) {
  const remote = readRemoteManifest(store);
  if (!remote) throw new Error("release backup: no remote manifest.json found in bucket");
  const keys = Object.keys(remote.files).sort();
  for (const key of keys) {
    const problem = keyProblem(key);
    if (problem) throw new Error(`release backup: refused remote key (${problem})`);
    blobKeyForMeta(key, remote.files[key]);
  }
  assertNotSymlink(recordsDir);
  assertNotSymlink(siteDir);
  if (!force) {
    const existing = collectLocal(recordsDir, siteDir);
    if (existing.size > 0) {
      throw new Error(`release backup: local state is not empty (${existing.size} files); pass --force to overwrite`);
    }
  }
  const staging = mkdtempSync(join(tmpdir(), "sa-backup-pull-"));
  try {
    const staged = [];
    for (const key of keys) {
      const expected = remote.files[key];
      const blobKey = blobKeyForMeta(key, expected);
      const tempPath = join(staging, ...key.split("/"));
      if (!store.getFile(blobKey, tempPath))
        throw new Error(`release backup: remote object missing: ${blobKey} (${key})`);
      const actualHash = sha256File(tempPath);
      const actualBytes = statSync(tempPath).size;
      if (actualHash !== expected.sha256 || actualBytes !== expected.bytes) {
        throw new Error(
          `release backup: integrity mismatch for ${key} (expected ${expected.sha256}, got ${actualHash})`,
        );
      }
      staged.push({ key, tempPath });
    }
    // Check every destination root and existing path component unconditionally before writing the first file.
    for (const { key } of staged) assertSafeRestorePath(key, recordsDir, siteDir);
    for (const { key, tempPath } of staged) {
      const target = localPathFor(key, recordsDir, siteDir);
      mkdirSync(dirname(target), { recursive: true });
      cpSync(tempPath, target, { force: true });
    }
    return { restored: staged.length, updatedAt: remote.updatedAt };
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

function main(argv) {
  const args = [...argv];
  const command = args.shift();
  let ifConfigured = false;
  let force = false;
  while (args[0]?.startsWith("--")) {
    const flag = args.shift();
    if (flag === "--if-configured") ifConfigured = true;
    else if (flag === "--force") force = true;
    else throw new Error(`unknown option ${flag}`);
  }
  const [recordsDir, siteDir] = args;
  if (!command || !recordsDir || !siteDir || !["push", "verify", "pull", "status"].includes(command)) {
    console.error(
      "usage: node scripts/release-backup.mjs push|verify|pull|status [--if-configured] [--force] <records dir> <site dir>",
    );
    process.exit(2);
  }
  const config = readBackupConfig();
  if (!config) {
    if (command === "status") {
      console.log(`backup: not configured (set SA_BACKUP_BUCKET or create ~/.studium-autopilot/backup.json)`);
      return;
    }
    if (ifConfigured) {
      console.log("backup: skipped (not configured; see docs/release.md › Backup)");
      return;
    }
    throw new Error("release backup: not configured (set SA_BACKUP_BUCKET or ~/.studium-autopilot/backup.json)");
  }
  const store = createWranglerStore(config.bucket);
  if (command === "push") {
    const r = pushBackup({ recordsDir, siteDir, store });
    console.log(`backup push (${config.bucket}): ${r.uploaded} uploaded, ${r.skipped} unchanged (${r.total} total)`);
  } else if (command === "verify") {
    const r = verifyBackup({ recordsDir, siteDir, store });
    if (!r.ok) {
      console.error(`backup verify (${config.bucket}): drift detected`, JSON.stringify(r));
      process.exit(1);
    }
    console.log(`backup verify (${config.bucket}): ok (${r.total} files match, updated ${r.updatedAt})`);
  } else if (command === "pull") {
    const r = pullBackup({ recordsDir, siteDir, store, force });
    console.log(`backup pull (${config.bucket}): restored ${r.restored} files (from ${r.updatedAt})`);
  } else {
    const local = collectLocal(recordsDir, siteDir);
    const remote = readRemoteManifest(store);
    console.log(`backup bucket: ${config.bucket}`);
    console.log(`local files:   ${local.size}`);
    console.log(
      `remote files:  ${remote ? `${Object.keys(remote.files).length} (updated ${remote.updatedAt})` : "none"}`,
    );
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
