/**
 * Allowlist, secret denylist, Windows filename validation, and symlink-safe traversal/restore checks for
 * `scripts/release-backup.mjs`.
 */
import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, posix, resolve } from "node:path";

const RUNTIME_ID = "(?:[0-9]+|a[0-9]+|w[0-9]+\\.[0-9]+\\.[0-9]+)";
const SAFE_SEGMENT = /^[A-Za-z0-9._@+-]+$/;
const WINDOWS_RESERVED = /^(?:CON|PRN|AUX|NUL|COM[0-9]|LPT[0-9])(?:\.|$)/i;
const ALLOWED_KEY = new RegExp(
  `^(?:builds/releases\\.jsonl|builds/runtime-${RUNTIME_ID}\\.json|update-site/public/_headers|update-site/public/runtime-${RUNTIME_ID}/.+|update-site/signatures/runtime-${RUNTIME_ID}\\.sig)$`,
);
const SECRET_EXT = /\.(?:p8|p12|pem|key|jks|keystore|pfx|env|crt|csr|secret)$/i;
const SECRET_NAME = /(?:^|[/._-])(?:password|secret|token|credential|authkey|cloudflare|private)(?:$|[/._-])/i;

/** Returns true when any segment of `key` matches the secret extension or secret-name denylist. */
export function isSecretPath(key) {
  return key.split("/").some((part) => SECRET_EXT.test(part) || SECRET_NAME.test(part));
}

/** Why `key` may not be backed up or restored, or null when safe and allowlisted. */
export function keyProblem(key) {
  if (typeof key !== "string" || !key || key.includes("\\") || key.startsWith("/") || key.includes("\0")) {
    return `invalid key "${key}"`;
  }
  const parts = key.split("/");
  for (const part of parts) {
    if (!part || part === "." || part === "..") return `unsafe path segment in "${key}"`;
    if (part.endsWith(".") || part.endsWith(" ") || WINDOWS_RESERVED.test(part) || !SAFE_SEGMENT.test(part)) {
      return `unsafe filename segment "${part}" in "${key}"`;
    }
    if (SECRET_EXT.test(part) || SECRET_NAME.test(part)) return `refused secret-like path "${key}"`;
  }
  if (!ALLOWED_KEY.test(key)) return `key "${key}" is outside the release backup allowlist`;
  return null;
}

export const sha256File = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

function lstatOrNull(path) {
  try {
    return lstatSync(path);
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
}

/** Rejects a symbolic link or junction at `path` (including broken symlinks); returns its lstat or null if absent. */
export function assertNotSymlink(path) {
  const stat = lstatOrNull(path);
  if (stat?.isSymbolicLink()) throw new Error(`release backup: refused symlink ${path}`);
  return stat;
}

/** Rejects any existing symbolic link or junction at `path` or any of its ancestor directories. */
export function assertNoSymlinkAncestors(path) {
  const chain = [];
  let cur = resolve(path);
  while (true) {
    chain.push(cur);
    const parent = dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
  let leafStat = null;
  for (let i = chain.length - 1; i >= 0; i--) {
    const stat = assertNotSymlink(chain[i]);
    if (i === 0) leafStat = stat;
  }
  return leafStat;
}

function walkFiles(root, prefix, out) {
  const rootStat = assertNotSymlink(root);
  if (!rootStat) return;
  if (!rootStat.isDirectory()) throw new Error(`release backup: expected directory at ${root}`);
  for (const entry of readdirSync(root)) {
    const full = join(root, entry);
    const stat = assertNotSymlink(full);
    if (!stat) continue;
    const key = posix.join(prefix, entry);
    if (stat.isDirectory()) walkFiles(full, key, out);
    else if (stat.isFile()) {
      if (isSecretPath(key)) throw new Error(`release backup: refused secret-like path "${key}" (${full})`);
      if (keyProblem(key) !== null) continue;
      out.set(key, { path: full, sha256: sha256File(full), bytes: stat.size });
    }
  }
}

/** Collects every allowlisted local file from `recordsDir` and `siteDir`, refusing symlinked roots/entries or secret-like files. */
export function collectLocal(recordsDir, siteDir) {
  const files = new Map();
  if (recordsDir) {
    const rootStat = assertNotSymlink(recordsDir);
    if (rootStat) {
      if (!rootStat.isDirectory()) throw new Error(`release backup: expected directory at ${recordsDir}`);
      for (const entry of readdirSync(recordsDir)) {
        const full = join(recordsDir, entry);
        const stat = assertNotSymlink(full);
        if (!stat || !stat.isFile()) continue;
        if (SECRET_EXT.test(entry) || SECRET_NAME.test(entry)) {
          throw new Error(`release backup: refused secret-like file ${full}`);
        }
        const key = `builds/${entry}`;
        if (keyProblem(key) !== null) continue;
        files.set(key, { path: full, sha256: sha256File(full), bytes: stat.size });
      }
    }
  }
  if (siteDir) {
    const siteStat = assertNotSymlink(siteDir);
    if (siteStat) {
      if (!siteStat.isDirectory()) throw new Error(`release backup: expected directory at ${siteDir}`);
      walkFiles(join(siteDir, "public"), "update-site/public", files);
      walkFiles(join(siteDir, "signatures"), "update-site/signatures", files);
    }
  }
  return files;
}

/** Maps a validated logical key back to its local path under `recordsDir` or `siteDir`. */
export function localPathFor(key, recordsDir, siteDir) {
  const problem = keyProblem(key);
  if (problem) throw new Error(`release backup: ${problem}`);
  if (key.startsWith("builds/")) return join(recordsDir, ...key.slice("builds/".length).split("/"));
  return join(siteDir, ...key.slice("update-site/".length).split("/"));
}

/**
 * Verifies that neither `recordsDir`/`siteDir` nor any existing path component of `key` is a symlink or junction.
 * Runs unconditionally before restoring any file, even under `--force`.
 */
export function assertSafeRestorePath(key, recordsDir, siteDir) {
  const problem = keyProblem(key);
  if (problem) throw new Error(`release backup: ${problem}`);
  const isBuilds = key.startsWith("builds/");
  const base = isBuilds ? recordsDir : siteDir;
  const parts = key.slice(isBuilds ? "builds/".length : "update-site/".length).split("/");
  const baseStat = assertNoSymlinkAncestors(base);
  if (baseStat && !baseStat.isDirectory()) throw new Error(`release backup: restore root is not a directory (${base})`);
  let cur = base;
  for (let i = 0; i < parts.length; i++) {
    cur = join(cur, parts[i]);
    const stat = assertNotSymlink(cur);
    if (!stat) return;
    const isLeaf = i === parts.length - 1;
    if (!isLeaf && !stat.isDirectory()) throw new Error(`release backup: restore ancestor is not a directory (${cur})`);
    if (isLeaf && stat.isDirectory()) throw new Error(`release backup: restore target is a directory (${cur})`);
  }
}
