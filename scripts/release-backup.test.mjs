import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { collectLocal, keyProblem, pullBackup, pushBackup, readBackupConfig, verifyBackup } from "./release-backup.mjs";

const dirs = [];
const makeDir = () => {
  const dir = mkdtempSync(join(tmpdir(), "sa-backup-test-"));
  dirs.push(dir);
  return dir;
};

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

function memoryStore() {
  const objects = new Map();
  const puts = [];
  return {
    objects,
    puts,
    putFile(key, filePath) {
      puts.push(key);
      objects.set(key, Buffer.from(readFileSync(filePath)));
    },
    getFile(key, destPath) {
      const data = objects.get(key);
      if (!data) return false;
      mkdirSync(dirname(destPath), { recursive: true });
      writeFileSync(destPath, data);
      return true;
    },
  };
}

function seedLocal(root) {
  const recordsDir = join(root, "builds");
  const siteDir = join(root, "update-site");
  mkdirSync(recordsDir, { recursive: true });
  mkdirSync(join(siteDir, "public/runtime-8/update-1"), { recursive: true });
  mkdirSync(join(siteDir, "signatures"), { recursive: true });
  writeFileSync(join(recordsDir, "releases.jsonl"), '{"channel":"ios-binary"}\n');
  writeFileSync(join(recordsDir, "runtime-8.json"), '{"fingerprints":{"ios":"abc"}}\n');
  writeFileSync(join(recordsDir, "runtime-a4.json"), '{"fingerprints":{"android":"def"}}\n');
  // Backup copies like .bak-* are ignored by the allowlist.
  writeFileSync(join(recordsDir, "runtime-8.json.bak-old"), "ignored");
  writeFileSync(join(siteDir, "public/_headers"), "/runtime-8/manifest.json\n  expo-signature: sig=abc\n");
  writeFileSync(join(siteDir, "public/runtime-8/manifest.json"), '{"id":"update-1"}\n');
  writeFileSync(join(siteDir, "public/runtime-8/update-1/bundle.hbc"), "hermes-bytes");
  writeFileSync(join(siteDir, "signatures/runtime-8.sig"), "sig=abc\n");
  return { recordsDir, siteDir };
}

describe("keyProblem", () => {
  it("allows only ledger, runtime records, OTA public files and signatures", () => {
    expect(keyProblem("builds/releases.jsonl")).toBeNull();
    expect(keyProblem("builds/runtime-8.json")).toBeNull();
    expect(keyProblem("builds/runtime-a4.json")).toBeNull();
    expect(keyProblem("update-site/public/_headers")).toBeNull();
    expect(keyProblem("update-site/public/runtime-8/manifest.json")).toBeNull();
    expect(keyProblem("update-site/public/runtime-a4/id/assets/a.png")).toBeNull();
    expect(keyProblem("update-site/signatures/runtime-8.sig")).toBeNull();
    expect(keyProblem("builds/runtime-8.json.bak-old")).toMatch(/allowlist/);
    expect(keyProblem("update-site/other/file.txt")).toMatch(/allowlist/);
  });

  it("refuses secret extensions, secret-like names and traversal", () => {
    for (const bad of [
      "builds/AuthKey_123.p8",
      "builds/upload-key.p12",
      "builds/certificate.pem",
      "builds/private.key",
      "builds/cloudflare.env",
      "update-site/public/runtime-8/upload-key.password",
      "update-site/public/runtime-8/api-token.txt",
      "builds/../secrets.json",
      "builds\\releases.jsonl",
    ]) {
      expect(keyProblem(bad)).not.toBeNull();
    }
  });
});

describe("collectLocal", () => {
  it("collects allowlisted files and ignores .bak files", () => {
    const { recordsDir, siteDir } = seedLocal(makeDir());
    const found = collectLocal(recordsDir, siteDir);
    expect([...found.keys()].sort()).toEqual([
      "builds/releases.jsonl",
      "builds/runtime-8.json",
      "builds/runtime-a4.json",
      "update-site/public/_headers",
      "update-site/public/runtime-8/manifest.json",
      "update-site/public/runtime-8/update-1/bundle.hbc",
      "update-site/signatures/runtime-8.sig",
    ]);
  });

  it("refuses secret-like files dropped into builds or update-site", () => {
    const { recordsDir, siteDir } = seedLocal(makeDir());
    writeFileSync(join(recordsDir, "AuthKey.p8"), "secret");
    expect(() => collectLocal(recordsDir, siteDir)).toThrow(/secret-like/);
  });

  it("refuses symlinks", () => {
    const root = makeDir();
    const { recordsDir, siteDir } = seedLocal(root);
    const outside = join(root, "outside.txt");
    writeFileSync(outside, "nope");
    try {
      symlinkSync(outside, join(siteDir, "public/runtime-8/link.txt"));
    } catch {
      return; // Windows without Developer Mode may disallow symlink creation.
    }
    expect(() => collectLocal(recordsDir, siteDir)).toThrow(/symlink/);
  });
});

describe("pushBackup, verifyBackup and pullBackup", () => {
  it("uploads incrementally, writes manifest.json last, and verifies clean match", () => {
    const { recordsDir, siteDir } = seedLocal(makeDir());
    const store = memoryStore();

    const first = pushBackup({ recordsDir, siteDir, store, now: () => "2026-12-21T12:00:00Z" });
    expect(first).toEqual({ total: 7, uploaded: 7, skipped: 0, updatedAt: "2026-12-21T12:00:00Z" });
    expect(store.puts.at(-1)).toBe("manifest.json");

    store.puts.length = 0;
    const second = pushBackup({ recordsDir, siteDir, store, now: () => "2026-12-21T12:05:00Z" });
    expect(second).toEqual({ total: 7, uploaded: 0, skipped: 7, updatedAt: "2026-12-21T12:05:00Z" });
    expect(store.puts).toEqual(["manifest.json"]);

    expect(verifyBackup({ recordsDir, siteDir, store })).toEqual({
      ok: true,
      updatedAt: "2026-12-21T12:05:00Z",
      total: 7,
      missing: [],
      changed: [],
      extra: [],
    });

    // Mutate one file locally and confirm verify detects drift and push uploads only that file + manifest.
    writeFileSync(join(recordsDir, "releases.jsonl"), '{"channel":"ios-binary"}\n{"channel":"android-binary"}\n');
    expect(verifyBackup({ recordsDir, siteDir, store }).changed).toEqual(["builds/releases.jsonl"]);

    store.puts.length = 0;
    const third = pushBackup({ recordsDir, siteDir, store, now: () => "2026-12-21T12:10:00Z" });
    expect(third.uploaded).toBe(1);
    expect(third.skipped).toBe(6);
    expect(store.puts).toEqual(["builds/releases.jsonl", "manifest.json"]);
  });

  it("restores into an empty target, refuses non-empty without --force, and verifies hashes", () => {
    const src = seedLocal(makeDir());
    const store = memoryStore();
    pushBackup({ ...src, store, now: () => "2026-12-21T12:00:00Z" });

    const dest = makeDir();
    const recordsDir = join(dest, "builds");
    const siteDir = join(dest, "update-site");
    const pulled = pullBackup({ recordsDir, siteDir, store });
    expect(pulled).toEqual({ restored: 7, updatedAt: "2026-12-21T12:00:00Z" });
    expect(verifyBackup({ recordsDir, siteDir, store }).ok).toBe(true);
    expect(readFileSync(join(siteDir, "signatures/runtime-8.sig"), "utf8")).toBe("sig=abc\n");

    expect(() => pullBackup({ recordsDir, siteDir, store })).toThrow(/not empty/);
    expect(pullBackup({ recordsDir, siteDir, store, force: true }).restored).toBe(7);

    // Tamper remote blob and verify pull refuses before touching target.
    const cleanDest = makeDir();
    store.objects.set("builds/releases.jsonl", Buffer.from("corrupted"));
    expect(() => pullBackup({ recordsDir: join(cleanDest, "builds"), siteDir: join(cleanDest, "update-site"), store })).toThrow(
      /integrity mismatch/,
    );
    expect(existsSync(join(cleanDest, "builds/releases.jsonl"))).toBe(false);
  });

  it("refuses a tampered remote manifest with traversal or secret keys", () => {
    const store = memoryStore();
    const bad = Buffer.from("evil");
    const sha256 = createHash("sha256").update(bad).digest("hex");
    store.objects.set("manifest.json", Buffer.from(JSON.stringify({ version: 1, updatedAt: "2026-12-21T12:00:00Z", files: { "builds/../evil.txt": { sha256, bytes: bad.length } } })));
    const dest = makeDir();
    expect(() => pullBackup({ recordsDir: join(dest, "builds"), siteDir: join(dest, "update-site"), store })).toThrow(/refused remote key/);
  });
});

describe("readBackupConfig", () => {
  it("reads SA_BACKUP_BUCKET or ~/.studium-autopilot/backup.json and returns null when unconfigured", () => {
    const home = makeDir();
    expect(readBackupConfig({}, home)).toBeNull();
    expect(readBackupConfig({ SA_BACKUP_BUCKET: "sa-release-backup" }, home)).toEqual({ bucket: "sa-release-backup" });
    mkdirSync(join(home, ".studium-autopilot"), { recursive: true });
    writeFileSync(join(home, ".studium-autopilot/backup.json"), JSON.stringify({ bucket: "sa-release-backup" }));
    expect(readBackupConfig({}, home)).toEqual({ bucket: "sa-release-backup" });
    writeFileSync(join(home, ".studium-autopilot/backup.json"), JSON.stringify({ bucket: "BAD_BUCKET!" }));
    expect(() => readBackupConfig({}, home)).toThrow(/invalid bucket name/);
  });
});
