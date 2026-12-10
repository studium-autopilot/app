import { execFile } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { parseHeaders, siteServer } from "./update-serve.mjs";

const scripts = fileURLToPath(new URL(".", import.meta.url));
const root = mkdtempSync(join(tmpdir(), "sa-update-serve-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

const node = (script, args, env = process.env) =>
  new Promise((resolve) =>
    execFile(process.execPath, [join(scripts, script), ...args], { env, encoding: "utf8", timeout: 30_000 }, (error, stdout, stderr) =>
      resolve({ code: error ? error.code : 0, stdout, stderr }),
    ),
  );

// The whole path of release.sh update without expo and Pages: an export of both platforms, signed with a key of our own
// (update-manifest.mjs), added to one site (update-site.mjs), served as Pages serves it and checked as each platform's device.
const home = join(root, "home");
const app = join(root, "app");
const site = join(root, "site");
const ids = {};
beforeAll(async () => {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  mkdirSync(join(home, ".studium-autopilot", "code-signing"), { recursive: true });
  writeFileSync(join(home, ".studium-autopilot", "code-signing", "private-key.pem"), privateKey.export({ type: "pkcs8", format: "pem" }));
  mkdirSync(join(app, "certs"), { recursive: true });
  writeFileSync(join(app, "certs", "certificate.pem"), publicKey.export({ type: "spki", format: "pem" }));
  writeFileSync(join(app, "app.config.ts"), 'codeSigningMetadata: { keyid: "main", alg: "rsa-v1_5-sha256" },\n');

  const dist = join(root, "dist");
  for (const platform of ["ios", "android"]) {
    mkdirSync(join(dist, "_expo", "static", "js", platform), { recursive: true });
    writeFileSync(join(dist, "_expo", "static", "js", platform, "entry-1.hbc"), `${platform} bundle`);
  }
  mkdirSync(join(dist, "assets"));
  writeFileSync(join(dist, "assets", "aaaa"), "a png");
  const files = (platform) => ({ bundle: `_expo/static/js/${platform}/entry-1.hbc`, assets: [{ path: "assets/aaaa", ext: "png" }] });
  writeFileSync(join(dist, "metadata.json"), JSON.stringify({ fileMetadata: { ios: files("ios"), android: files("android") } }));
  const config = join(root, "config.json");
  writeFileSync(config, JSON.stringify({ version: "1.0.3", runtimeVersion: "6", android: { runtimeVersion: "a1" } }));

  const env = { ...process.env, HOME: home, USERPROFILE: home };
  for (const [platform, runtime] of [["ios", "6"], ["android", "a1"]]) {
    const made = await node("update-manifest.mjs", [platform, dist, config, join(root, "updates"), "a".repeat(40)], env);
    expect(made.stderr).toBe("");
    ids[platform] = made.stdout.trim();
    const added = await node("update-site.mjs", [site, join(root, "updates", ids[platform]), runtime]);
    expect(added.code).toBe(0);
  }
});

const check = (...args) => node("update-serve.mjs", [join(site, "public"), "--check", ...args]);

describe("update-serve.mjs", () => {
  it("serves Android's update so that update-check.mjs passes as Android", async () => {
    const result = await check("android", "a1", ids.android, app);
    expect(result.stderr).toBe("");
    expect(result.stdout).toBe(`ok: update ${ids.android} for runtime a1, 2 files, no-cache\n`);
  });

  it("serves iOS's update beside it, which passes as iOS", async () => {
    const result = await check("ios", "6", ids.ios, app);
    expect(result.stderr).toBe("");
    expect(result.stdout).toBe(`ok: update ${ids.ios} for runtime 6, 2 files, no-cache\n`);
  });

  // `release.sh status` reads the commit off the live manifest; the checks above prove a device's checks pass with it there.
  it("serves each update's commit in the signed manifest's extra.release", () => {
    for (const runtime of ["6", "a1"]) {
      const manifest = JSON.parse(readFileSync(join(site, "public", `runtime-${runtime}`, "manifest.json"), "utf8"));
      expect(manifest.extra.release).toEqual({ commit: "a".repeat(40), version: "1.0.3" });
    }
  });

  it("fails the check when a platform asks the other's runtime, or the certificate isn't the key's", async () => {
    const crossed = await check("android", "6", ids.ios, app);
    expect(crossed.code).toBe(1);
    expect(crossed.stderr).toContain("isn't Android's bundle");
    const other = join(root, "other-app");
    mkdirSync(join(other, "certs"), { recursive: true });
    const { publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
    writeFileSync(join(other, "certs", "certificate.pem"), publicKey.export({ type: "spki", format: "pem" }));
    writeFileSync(join(other, "app.config.ts"), readFileSync(join(app, "app.config.ts")));
    const unsigned = await check("android", "a1", ids.android, other);
    expect(unsigned.code).toBe(1);
    expect(unsigned.stderr).toContain("signature doesn't verify");
  });

  it("gives _headers' headers to their paths only, and serves neither _headers nor anything outside the folder", async () => {
    const server = siteServer(join(site, "public"));
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const at = (path) => fetch(`http://127.0.0.1:${server.address().port}${path}`);
    try {
      const manifest = await at("/runtime-a1/manifest.json");
      expect(manifest.headers.get("expo-protocol-version")).toBe("1");
      expect(manifest.headers.get("expo-signature")).toMatch(/^sig="[^"]+", keyid="main", alg="rsa-v1_5-sha256"$/);
      const bundle = await at(`/runtime-a1/${ids.android}/_expo/static/js/android/entry-1.hbc`);
      expect(await bundle.text()).toBe("android bundle");
      expect(bundle.headers.get("expo-signature")).toBeNull();
      expect((await at("/_headers")).status).toBe(404);
      for (const spelling of ["//_headers", "/runtime-a1/../_headers", "/runtime-a1/%2e%2e/_headers", "/_HEADERS", "/%5f%68eaders"]) {
        expect((await at(spelling)).status, spelling).toBe(404);
      }
      // A % that decodes to nothing is the client's mistake, not a crash of the server.
      expect((await at("/runtime-a1/%E0%A4%A")).status).toBe(400);
      expect((await at("/runtime-a1/manifest.json")).status).toBe(200);
      // An escaped slash survives the URL's own normalising and decodes to ../ only on the server.
      expect((await at("/..%2fsignatures/runtime-a1.sig")).status).toBe(404);
      expect((await at("/runtime-a2/manifest.json")).status).toBe(404);
    } finally {
      server.close();
    }
  });

  it("reads _headers as Pages writes it", () => {
    const rules = parseHeaders("/a/manifest.json\n  content-type: application/json\n  expo-signature: sig=\"x:y\"\r\n\n# note\n/b\n  x-one: 1\n");
    expect([...rules]).toEqual([
      ["/a/manifest.json", [["content-type", "application/json"], ["expo-signature", 'sig="x:y"']]],
      ["/b", [["x-one", "1"]]],
    ]);
  });
});
