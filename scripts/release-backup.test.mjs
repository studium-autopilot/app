import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  collectLocal,
  keyProblem,
  objectKeyFor,
  pullBackup,
  pushBackup,
  readBackupConfig,
  resolveWranglerEntry,
  verifyBackup,
} from "./release-backup.mjs";

const dirs = [];
const makeDir = () => {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), "sa-backup-test-"));
  dirs.push(dir);
  return dir;
};

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop(), { recursive: true, force: true });
});

function memoryStore({ failOnPut } = {}) {
  const objects = new Map();
  const puts = [];
  return {
    objects,
    puts,
    putFile(key, filePath) {
      puts.push(key);
      if (failOnPut?.(key, puts.length)) throw new Error(`simulated upload failure on ${key}`);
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
  writeFileSync(join(recordsDir, "runtime-8.json.bak-old"), "ignored");
  writeFileSync(join(siteDir, "public/_headers"), "/runtime-8/manifest.json\n  expo-signature: sig=abc\n");
  writeFileSync(join(siteDir, "public/runtime-8/manifest.json"), '{"id":"update-1"}\n');
  writeFileSync(join(siteDir, "public/runtime-8/update-1/bundle.hbc"), "hermes-bytes");
  writeFileSync(join(siteDir, "signatures/runtime-8.sig"), "sig=abc\n");
  return { recordsDir, siteDir };
}

function trySymlink(target, linkPath, type) {
  try {
    symlinkSync(target, linkPath, type);
    return true;
  } catch {
    return false; // Windows without Developer Mode may disallow file symlinks (junctions still work for dirs).
  }
}

describe("keyProblem", () => {
  it("allows only ledger, runtime records, OTA public files and signatures", () => {
    expect(keyProblem("builds/releases.jsonl")).toBeNull();
    expect(keyProblem("builds/runtime-8.json")).toBeNull();
    expect(keyProblem("builds/runtime-a4.json")).toBeNull();
    expect(keyProblem("update-site/public/_headers")).toBeNull();
    expect(keyProblem("update-site/public/runtime-8/manifest.json")).toBeNull();
    expect(keyProblem("update-site/public/runtime-a4/id/assets/icon@2x.png")).toBeNull();
    expect(keyProblem("update-site/signatures/runtime-8.sig")).toBeNull();
    expect(keyProblem("builds/runtime-8.json.bak-old")).toMatch(/allowlist/);
    expect(keyProblem("update-site/other/file.txt")).toMatch(/allowlist/);
  });

  it("refuses secret names, traversal, Windows reserved device names, and unsafe chars", () => {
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
      "update-site/public/runtime-8/CON",
      "update-site/public/runtime-8/nul.txt",
      "update-site/public/runtime-8/COM0",
      "update-site/public/runtime-8/LPT9.json",
      "update-site/public/runtime-8/file.",
      "update-site/public/runtime-8/bad:stream",
    ]) {
      expect(keyProblem(bad), bad).not.toBeNull();
    }
  });
});

describe("collectLocal", () => {
  it("skips stray non-allowlisted site files while still refusing secret-like files", () => {
    const { recordsDir, siteDir } = seedLocal(makeDir());
    writeFileSync(join(siteDir, "public/Thumbs.db"), "thumb");
    writeFileSync(join(siteDir, "signatures/x.bak"), "backup");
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

    writeFileSync(join(siteDir, "public/runtime-8/api-token.txt"), "secret");
    expect(() => collectLocal(recordsDir, siteDir)).toThrow(/secret-like/);
  });

  it("refuses secret-like files in builds and symlinked roots or entries", () => {
    const root = makeDir();
    const { recordsDir, siteDir } = seedLocal(root);
    writeFileSync(join(recordsDir, "AuthKey.p8"), "secret");
    expect(() => collectLocal(recordsDir, siteDir)).toThrow(/secret-like/);
    rmSync(join(recordsDir, "AuthKey.p8"));

    const outsideDir = join(root, "outside-dir");
    mkdirSync(outsideDir);
    const linkedSite = join(root, "linked-site");
    if (trySymlink(outsideDir, linkedSite, "junction")) {
      expect(() => collectLocal(recordsDir, linkedSite)).toThrow(/symlink/);
    }
    const outsideFile = join(root, "outside.txt");
    writeFileSync(outsideFile, "nope");
    if (trySymlink(outsideFile, join(siteDir, "public/runtime-8/link.txt"))) {
      expect(() => collectLocal(recordsDir, siteDir)).toThrow(/symlink/);
    }
  });
});

describe("pushBackup, verifyBackup and pullBackup", () => {
  it("uploads content-addressed blobs incrementally, writes manifest last, and keeps old generation intact on failure", () => {
    const { recordsDir, siteDir } = seedLocal(makeDir());
    const store = memoryStore();

    const first = pushBackup({ recordsDir, siteDir, store, now: () => "2026-12-21T12:00:00Z" });
    expect(first).toEqual({ total: 7, uploaded: 7, skipped: 0, updatedAt: "2026-12-21T12:00:00Z" });
    expect(store.puts.at(-1)).toBe("manifest.json");
    expect(store.puts.slice(0, -1).every((k) => k.startsWith("objects/"))).toBe(true);

    store.puts.length = 0;
    const second = pushBackup({ recordsDir, siteDir, store, now: () => "2026-12-21T12:05:00Z" });
    expect(second).toEqual({ total: 7, uploaded: 0, skipped: 7, updatedAt: "2026-12-21T12:05:00Z" });
    expect(store.puts).toEqual(["manifest.json"]);
    expect(verifyBackup({ recordsDir, siteDir, store }).ok).toBe(true);

    // Mutate two files locally and interrupt the push after the first blob upload, before manifest.json updates.
    writeFileSync(join(recordsDir, "releases.jsonl"), '{"channel":"ios-binary"}\n{"channel":"android-binary"}\n');
    writeFileSync(join(siteDir, "signatures/runtime-8.sig"), "sig=new\n");
    expect(verifyBackup({ recordsDir, siteDir, store }).changed).toEqual([
      "builds/releases.jsonl",
      "update-site/signatures/runtime-8.sig",
    ]);

    let putsInFailedRun = 0;
    const failingStore = {
      ...store,
      putFile(key, filePath) {
        putsInFailedRun++;
        if (putsInFailedRun === 2) throw new Error("network down");
        store.putFile(key, filePath);
      },
    };
    expect(() => pushBackup({ recordsDir, siteDir, store: failingStore })).toThrow(/network down/);

    // Previous manifest and every one of its blobs must still restore cleanly into a fresh directory.
    const recovered = makeDir();
    const pulled = pullBackup({
      recordsDir: join(recovered, "builds"),
      siteDir: join(recovered, "update-site"),
      store,
    });
    expect(pulled).toEqual({ restored: 7, updatedAt: "2026-12-21T12:05:00Z" });
    expect(readFileSync(join(recovered, "builds/releases.jsonl"), "utf8")).toBe('{"channel":"ios-binary"}\n');
    expect(readFileSync(join(recovered, "update-site/signatures/runtime-8.sig"), "utf8")).toBe("sig=abc\n");
  });

  it("refuses non-empty target without --force, verifies hashes, and refuses symlinked restore targets even with --force", () => {
    const src = seedLocal(makeDir());
    const store = memoryStore();
    pushBackup({ ...src, store, now: () => "2026-12-21T12:00:00Z" });

    const dest = makeDir();
    const recordsDir = join(dest, "builds");
    const siteDir = join(dest, "update-site");
    expect(pullBackup({ recordsDir, siteDir, store }).restored).toBe(7);
    expect(() => pullBackup({ recordsDir, siteDir, store })).toThrow(/not empty/);
    expect(pullBackup({ recordsDir, siteDir, store, force: true }).restored).toBe(7);

    // Symlinked directory inside restore target and symlinked ancestor of restore root must both be refused under --force.
    const evilTarget = makeDir();
    const linkedDest = makeDir();
    mkdirSync(join(linkedDest, "update-site/public"), { recursive: true });
    if (trySymlink(evilTarget, join(linkedDest, "update-site/public/runtime-8"), "junction")) {
      expect(() =>
        pullBackup({
          recordsDir: join(linkedDest, "builds"),
          siteDir: join(linkedDest, "update-site"),
          store,
          force: true,
        }),
      ).toThrow(/symlink/);
      expect(existsSync(join(evilTarget, "manifest.json"))).toBe(false);
    }
    const linkedAncestor = join(makeDir(), "linked-parent");
    if (trySymlink(evilTarget, linkedAncestor, "junction")) {
      expect(() =>
        pullBackup({
          recordsDir: join(linkedAncestor, "builds"),
          siteDir: join(makeDir(), "update-site"),
          store,
          force: true,
        }),
      ).toThrow(/symlink/);
      expect(existsSync(join(evilTarget, "builds/releases.jsonl"))).toBe(false);
    }

    // Tamper remote blob and verify pull refuses before writing any file.
    const manifest = JSON.parse(store.objects.get("manifest.json").toString("utf8"));
    store.objects.set(objectKeyFor(manifest.files["builds/releases.jsonl"].sha256), Buffer.from("corrupted"));
    const cleanDest = makeDir();
    expect(() =>
      pullBackup({ recordsDir: join(cleanDest, "builds"), siteDir: join(cleanDest, "update-site"), store }),
    ).toThrow(/integrity mismatch/);
    expect(existsSync(join(cleanDest, "builds/releases.jsonl"))).toBe(false);
  });

  it("refuses a tampered remote manifest with traversal or reserved Windows names", () => {
    const store = memoryStore();
    const bad = Buffer.from("evil");
    const sha256 = createHash("sha256").update(bad).digest("hex");
    store.objects.set(
      "manifest.json",
      Buffer.from(
        JSON.stringify({
          version: 1,
          updatedAt: "2026-12-21T12:00:00Z",
          files: { "update-site/public/runtime-8/CON": { sha256, bytes: bad.length } },
        }),
      ),
    );
    const dest = makeDir();
    expect(() => pullBackup({ recordsDir: join(dest, "builds"), siteDir: join(dest, "update-site"), store })).toThrow(
      /refused remote key/,
    );
  });
});

describe("readBackupConfig and resolveWranglerEntry", () => {
  it("reads SA_BACKUP_BUCKET or ~/.studium-autopilot/backup.json and resolves JS wrangler entrypoint", () => {
    const home = makeDir();
    expect(readBackupConfig({}, home)).toBeNull();
    expect(readBackupConfig({ SA_BACKUP_BUCKET: "sa-release-backup" }, home)).toEqual({ bucket: "sa-release-backup" });
    mkdirSync(join(home, ".studium-autopilot"), { recursive: true });
    writeFileSync(join(home, ".studium-autopilot/backup.json"), JSON.stringify({ bucket: "sa-release-backup" }));
    expect(readBackupConfig({}, home)).toEqual({ bucket: "sa-release-backup" });
    writeFileSync(join(home, ".studium-autopilot/backup.json"), JSON.stringify({ bucket: "BAD_BUCKET!" }));
    expect(() => readBackupConfig({}, home)).toThrow(/invalid bucket name/);

    expect(() => resolveWranglerEntry(home)).toThrow(/node_modules\/wrangler/);
    const fakeWrangler = join(home, "node_modules/wrangler/bin/wrangler.js");
    mkdirSync(dirname(fakeWrangler), { recursive: true });
    writeFileSync(fakeWrangler, "");
    expect(resolveWranglerEntry(home)).toBe(fakeWrangler);
  });
});
