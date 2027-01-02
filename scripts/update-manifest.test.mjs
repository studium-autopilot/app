import { execFile } from "node:child_process";
import { createHash, generateKeyPairSync, verify } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { readManifest } from "../apps/desktop/src/main/pageUpdate/manifest.ts";

const script = fileURLToPath(new URL("update-manifest.mjs", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "sa-update-manifest-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

// A key of our own where the script looks for the PC's (~/.studium-autopilot/code-signing), under a scratch home.
const home = join(root, "home");
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
mkdirSync(join(home, ".studium-autopilot", "code-signing"), { recursive: true });
writeFileSync(
  join(home, ".studium-autopilot", "code-signing", "private-key.pem"),
  privateKey.export({ type: "pkcs8", format: "pem" }),
);

// An `expo export` of both platforms as Expo lays it out: one Hermes bundle each, a shared asset and an Android-only one.
const exportDir = join(root, "dist");
const FILES = {
  "_expo/static/js/ios/entry-1111.hbc": "the iOS bundle",
  "_expo/static/js/android/entry-2222.hbc": "the Android bundle",
  "assets/aaaa": "a png both use",
  "assets/bbbb": "a font only Android's export lists",
};
for (const [path, text] of Object.entries(FILES)) {
  mkdirSync(join(exportDir, path, ".."), { recursive: true });
  writeFileSync(join(exportDir, path), text);
}
const metadata = (platform, bundle, assets) => ({ [platform]: { bundle, assets } });
writeFileSync(
  join(exportDir, "metadata.json"),
  JSON.stringify({
    version: 0,
    bundler: "metro",
    fileMetadata: {
      ...metadata("ios", "_expo/static/js/ios/entry-1111.hbc", [{ path: "assets/aaaa", ext: "png" }]),
      ...metadata("android", "_expo/static/js/android/entry-2222.hbc", [
        { path: "assets/aaaa", ext: "png" },
        { path: "assets/bbbb", ext: "ttf" },
      ]),
    },
  }),
);
// The public config as `expo config --type public` prints it: Android's runtime line beside the top level's.
const config = {
  name: "Studium Autopilot",
  version: "1.0.2",
  runtimeVersion: "6",
  android: { package: "x", runtimeVersion: "a1" },
};
const configFile = join(root, "config.json");
writeFileSync(configFile, JSON.stringify(config));

const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const sha = (path) =>
  createHash("sha256")
    .update(readFileSync(join(exportDir, path)))
    .digest("base64url");

/** One run for `platform` into a fresh out folder: the id it printed and the update folder it wrote. */
function run(platform, configPath = configFile, commit = COMMIT, ...extra) {
  const out = mkdtempSync(join(root, "out-"));
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  return new Promise((resolve) =>
    execFile(
      process.execPath,
      [script, platform, exportDir, configPath, out, commit, ...extra].filter((arg) => arg != null),
      { env, encoding: "utf8" },
      (error, stdout, stderr) => {
        const id = stdout.trim();
        resolve({ code: error ? error.code : 0, stderr, id, dir: join(out, id) });
      },
    ),
  );
}

const read = (dir) => {
  const text = readFileSync(join(dir, "manifest.json"), "utf8");
  const sig = /^sig="([^"]+)", keyid="main", alg="rsa-v1_5-sha256"$/.exec(
    readFileSync(join(dir, "manifest.json.sig"), "utf8"),
  )?.[1];
  return { text, manifest: JSON.parse(text), sig };
};

/** JSON with sorted keys, as update-manifest.mjs hashes the config. */
const canonical = (value) =>
  Array.isArray(value)
    ? `[${value.map(canonical).join(",")}]`
    : value && typeof value === "object"
      ? `{${Object.keys(value)
          .sort()
          .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
          .join(",")}}`
      : JSON.stringify(value);

/** The update id as update-manifest.mjs makes it: the runtime, the files' hashes, then the config's. */
function idOf(runtime, paths, conf = config) {
  const configHash = createHash("sha256").update(canonical(conf)).digest("base64url");
  const hash = createHash("sha256")
    .update(`${runtime}\n${paths.map(sha).join("\n")}\n${configHash}`)
    .digest("hex");
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `4${hash.slice(13, 16)}`,
    `8${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ].join("-");
}

describe("update-manifest.mjs", () => {
  it("signs iOS's bundle and assets for the top-level runtime, as before Android had a line of its own", async () => {
    const result = await run("ios");
    expect(result.stderr).toBe("");
    const { text, manifest, sig } = read(result.dir);
    expect(verify("sha256", Buffer.from(text), publicKey, Buffer.from(sig, "base64"))).toBe(true);
    expect(result.id).toBe(idOf("6", ["_expo/static/js/ios/entry-1111.hbc", "assets/aaaa"]));
    expect(Object.keys(manifest)).toEqual([
      "id",
      "createdAt",
      "runtimeVersion",
      "launchAsset",
      "assets",
      "metadata",
      "extra",
    ]);
    expect(manifest).toMatchObject({ id: result.id, runtimeVersion: "6", metadata: {}, extra: { expoClient: config } });
    expect(manifest.extra.release).toEqual({ commit: COMMIT, version: "1.0.2" });
    expect(manifest.launchAsset).toEqual({
      hash: sha("_expo/static/js/ios/entry-1111.hbc"),
      key: "entry-1111.hbc",
      fileExtension: ".bundle",
      contentType: "application/javascript",
      url: `${result.id}/_expo/static/js/ios/entry-1111.hbc`,
    });
    expect(manifest.assets).toEqual([
      {
        hash: sha("assets/aaaa"),
        key: "aaaa",
        fileExtension: ".png",
        contentType: "image/png",
        url: `${result.id}/assets/aaaa`,
      },
    ]);
    expect(readdirSync(join(result.dir, "_expo", "static", "js"))).toEqual(["ios"]);
  });

  it("signs Android's bundle and assets for android.runtimeVersion, so no iOS binary takes it", async () => {
    const result = await run("android");
    expect(result.stderr).toBe("");
    const { text, manifest, sig } = read(result.dir);
    expect(verify("sha256", Buffer.from(text), publicKey, Buffer.from(sig, "base64"))).toBe(true);
    expect(result.id).toBe(idOf("a1", ["_expo/static/js/android/entry-2222.hbc", "assets/aaaa", "assets/bbbb"]));
    expect(manifest.runtimeVersion).toBe("a1");
    expect(manifest.launchAsset.url).toBe(`${result.id}/_expo/static/js/android/entry-2222.hbc`);
    expect(manifest.assets.map((asset) => [asset.key, asset.fileExtension, asset.contentType])).toEqual([
      ["aaaa", ".png", "image/png"],
      ["bbbb", ".ttf", "application/octet-stream"],
    ]);
    // The embedded config's shape: expo-constants reads the same public config on both platforms.
    expect(manifest.extra).toEqual({ expoClient: config, release: { commit: COMMIT, version: "1.0.2" } });
    expect(readFileSync(join(result.dir, "_expo/static/js/android/entry-2222.hbc"), "utf8")).toBe("the Android bundle");
    expect(existsSync(join(result.dir, "_expo/static/js/ios"))).toBe(false);
  });

  it("takes the top level's runtime for a platform without its own, as release.sh reads it", async () => {
    const topLevelOnly = join(root, "top-level-only.json");
    writeFileSync(topLevelOnly, JSON.stringify({ runtimeVersion: "6" }));
    expect(read((await run("android", topLevelOnly)).dir).manifest.runtimeVersion).toBe("6");
  });

  // The commit is what `release.sh status` reads off the live site; an update without it, or with a short id that may stop being
  // unique, would show there as "unknown commit".
  it("refuses an update without its commit's full id, and keeps the id the files' hash whatever the commit", async () => {
    expect((await run("ios", configFile, null)).stderr).toContain("usage: update-manifest.mjs");
    const short = await run("ios", configFile, "0123456");
    expect(short.code).toBe(1);
    expect(short.stderr).toContain('the commit must be a full commit id, not "0123456"');
    const other = await run("ios", configFile, "f".repeat(40));
    expect(other.id).toBe((await run("ios")).id);
    expect(read(other.dir).manifest.extra.release.commit).toBe("f".repeat(40));
  });

  it("gives a changed config a new id, and the same config in another key order the same one", async () => {
    const reordered = join(root, "reordered.json");
    writeFileSync(
      reordered,
      JSON.stringify({
        android: { runtimeVersion: "a1", package: "x" },
        runtimeVersion: "6",
        version: "1.0.2",
        name: "Studium Autopilot",
      }),
    );
    expect((await run("ios", reordered)).id).toBe((await run("ios")).id);
    const renamed = join(root, "renamed.json");
    writeFileSync(renamed, JSON.stringify({ ...config, name: "Studium Autopilot 2" }));
    expect((await run("ios", renamed)).id).not.toBe((await run("ios")).id);
  });

  it("names the key id and algorithm of codeSigningMetadata and checks the signature against the certificate", async () => {
    const app = join(root, "app");
    mkdirSync(join(app, "certs"), { recursive: true });
    writeFileSync(join(app, "certs", "certificate.pem"), publicKey.export({ type: "spki", format: "pem" }));
    const updates = {
      codeSigningCertificate: "./certs/certificate.pem",
      codeSigningMetadata: { keyid: "k2", alg: "rsa-v1_5-sha256" },
    };
    const signed = join(root, "signed.json");
    writeFileSync(signed, JSON.stringify({ ...config, updates }));
    const result = await run("ios", signed, COMMIT, app);
    expect(result.stderr).toBe("");
    expect(readFileSync(join(result.dir, "manifest.json.sig"), "utf8")).toMatch(
      /^sig="[^"]+", keyid="k2", alg="rsa-v1_5-sha256"$/,
    );

    // A certificate of another key: the binaries would refuse every update signed now, so nothing is written.
    const other = generateKeyPairSync("rsa", { modulusLength: 2048 }).publicKey;
    writeFileSync(join(app, "certs", "certificate.pem"), other.export({ type: "spki", format: "pem" }));
    const refused = await run("ios", signed, COMMIT, app);
    expect(refused.code).toBe(1);
    expect(refused.stderr).toContain("doesn't match ./certs/certificate.pem");
    expect(refused.id).toBe("");

    const otherAlg = join(root, "other-alg.json");
    writeFileSync(
      otherAlg,
      JSON.stringify({ ...config, updates: { ...updates, codeSigningMetadata: { keyid: "main", alg: "ecdsa" } } }),
    );
    expect((await run("ios", otherAlg, COMMIT, app)).stderr).toContain("rsa-v1_5-sha256 only");
  });

  it("signs a fix for the Windows app's page that its own loader takes", async () => {
    const web = join(root, "web");
    const page = {
      "index.html": "<html>",
      "_expo/static/js/web/[code]-1.js": "page",
      "metadata.json": "{}",
      "a.js.map": "{}",
    };
    for (const [path, text] of Object.entries(page)) {
      mkdirSync(join(web, path, ".."), { recursive: true });
      writeFileSync(join(web, path), text);
    }
    const out = join(root, "windows-out");
    const { id, stderr } = await new Promise((resolve) =>
      execFile(
        process.execPath,
        [script, "windows", web, configFile, out, COMMIT],
        { encoding: "utf8", env: { ...process.env, HOME: home, USERPROFILE: home } },
        (_, stdout, err) => resolve({ id: stdout.trim(), stderr: err }),
      ),
    );
    expect(stderr).toBe("");
    const signed = {
      text: readFileSync(join(out, id, "manifest.json"), "utf8"),
      signature: readFileSync(join(out, id, "manifest.json.sig"), "utf8"),
    };
    const certificate = publicKey.export({ type: "spki", format: "pem" });
    const manifest = readManifest(signed, { certificate, runtime: "w1.0.2" });
    expect(manifest).toMatchObject({ id });
    expect(manifest.files.map((file) => file.path)).toEqual(["_expo/static/js/web/[code]-1.js", "index.html"]);
    expect(readFileSync(join(out, id, "_expo/static/js/web/[code]-1.js"), "utf8")).toBe("page");
    expect(existsSync(join(out, id, "a.js.map"))).toBe(false);
  });

  it("refuses a platform it doesn't know and an export without the platform asked for", async () => {
    expect((await run("web")).stderr).toContain("usage: update-manifest.mjs <ios|android|windows>");
    const iosOnly = join(root, "ios-only");
    mkdirSync(iosOnly);
    writeFileSync(
      join(iosOnly, "metadata.json"),
      JSON.stringify({ fileMetadata: { ios: { bundle: "b", assets: [] } } }),
    );
    const result = await new Promise((resolve) =>
      execFile(
        process.execPath,
        [script, "android", iosOnly, configFile, join(root, "x"), COMMIT],
        { encoding: "utf8" },
        (error, _, stderr) => resolve({ code: error?.code, stderr }),
      ),
    );
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("holds no android export");
  });
});
