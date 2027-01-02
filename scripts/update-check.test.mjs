import { execFile } from "node:child_process";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const script = fileURLToPath(new URL("update-check.mjs", import.meta.url));
const ID = "aaaaaaaa-0000-4000-8000-000000000000";

// An app folder as update-check.mjs reads it: a key of our own in place of certs/certificate.pem (node verifies with either),
// and the codeSigningMetadata line of app.config.ts.
const app = mkdtempSync(join(tmpdir(), "sa-update-check-"));
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
mkdirSync(join(app, "certs"));
writeFileSync(join(app, "certs", "certificate.pem"), publicKey.export({ type: "spki", format: "pem" }));
writeFileSync(join(app, "app.config.ts"), 'codeSigningMetadata: { keyid: "main", alg: "rsa-v1_5-sha256" },\n');

// The key of another certificate: the one of a lost key's successor, which the app's binaries don't carry.
const otherKey = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey;

/** An update of `runtime` whose launch asset is `bundlePath`, signed with `key`, as update-manifest.mjs makes it. */
function update(runtime, bundlePath, key = privateKey) {
  const bundle = Buffer.from(`the update's bundle for runtime ${runtime}`);
  const manifest = JSON.stringify({
    id: ID,
    runtimeVersion: runtime,
    launchAsset: {
      hash: createHash("sha256").update(bundle).digest("base64url"),
      key: "entry",
      fileExtension: ".bundle",
      url: `${ID}/${bundlePath}`,
    },
    assets: [],
  });
  const sig = sign("sha256", Buffer.from(manifest), key).toString("base64");
  return { bundle, bundlePath, manifest, signature: `sig="${sig}", keyid="main", alg="rsa-v1_5-sha256"` };
}
// iOS's runtime 4 and Android's a1 on one site, as update-site.mjs keeps them; runtime-x1 is an Android runtime that was given iOS's
// bundle, which an Android binary must never run; runtimes 5 and a2 are signed with the other key.
/** A fix for the Windows app's page, whose one file is listed with `text`'s hash. */
function pageFix(runtime, text) {
  const files = [{ path: "index.html", sha256: createHash("sha256").update(text).digest("hex"), size: text.length }];
  const manifest = JSON.stringify({ id: ID, platform: "windows", runtimeVersion: runtime, files });
  const sig = sign("sha256", Buffer.from(manifest), privateKey).toString("base64");
  const signature = `sig="${sig}", keyid="main", alg="rsa-v1_5-sha256"`;
  return { bundle: Buffer.from("the page"), bundlePath: "index.html", manifest, signature };
}
const RUNTIMES = {
  4: update("4", "_expo/static/js/ios/entry-1.hbc"),
  a1: update("a1", "_expo/static/js/android/entry-2.hbc"),
  x1: update("x1", "_expo/static/js/ios/entry-1.hbc"),
  5: update("5", "_expo/static/js/ios/entry-1.hbc", otherKey),
  a2: update("a2", "_expo/static/js/android/entry-2.hbc", otherKey),
  "w2.0.0": pageFix("w2.0.0", "the page"),
  "w2.0.1": pageFix("w2.0.1", "another page"),
};

// The update address, with the layout of scripts/update-site.mjs: runtime-<n>/ at the root. `refuse` stands in for Cloudflare's
// Browser Integrity Check refusing a platform's default user agent on one path: as a challenge page (cf-mitigated) or a bare 403.
let cacheControl = "no-cache";
let refuse = null;
const requests = [];
const IOS = /^Studium%20Autopilot\/\d+ CFNetwork\/[\d.]+ Darwin\/[\d.]+$/;
const OKHTTP = /^okhttp\/4\.9\.2$/;
const server = createServer((request, response) => {
  requests.push({ url: request.url, agent: request.headers["user-agent"], platform: request.headers["expo-platform"] });
  if (refuse && request.url === refuse.path && refuse.agent.test(request.headers["user-agent"] ?? "")) {
    const headers = { "content-type": "text/html" };
    if (refuse.challenge) headers["cf-mitigated"] = "challenge";
    return response.writeHead(refuse.status, headers).end("<title>Just a moment...</title>");
  }
  for (const [runtime, { bundle, bundlePath, manifest, signature }] of Object.entries(RUNTIMES)) {
    if (request.url === `/runtime-${runtime}/manifest.json`) {
      const headers = { "content-type": "application/json", "expo-protocol-version": "1", "expo-signature": signature };
      if (cacheControl !== undefined) headers["cache-control"] = cacheControl;
      return response.writeHead(200, headers).end(manifest);
    }
    if (request.url === `/runtime-${runtime}/${ID}/${bundlePath}`) return response.writeHead(200).end(bundle);
  }
  response.writeHead(404).end();
});
let address = "";
beforeAll(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  address = `http://127.0.0.1:${server.address().port}`;
});
afterAll(() => {
  server.close();
  rmSync(app, { recursive: true, force: true });
});

/** One check of `runtime`'s manifest; with `platform`, as `--platform <platform>`, else without the option (iOS). */
function check({ platform, runtime = platform === "android" ? "a1" : "4" } = {}) {
  const args = [...(platform ? ["--platform", platform] : []), `${address}/runtime-${runtime}/manifest.json`, ID, app];
  return new Promise((resolve) =>
    execFile(process.execPath, [script, ...args], { encoding: "utf8", timeout: 30_000 }, (error, stdout, stderr) =>
      resolve({ code: error ? error.code : 0, stdout, stderr }),
    ),
  );
}

describe("update-check.mjs", () => {
  // Cloudflare Pages adds no-transform to a compressed answer, so the directive counts, not the header's whole text.
  it.each(["no-cache", "no-cache, no-transform", "no-transform,No-Cache"])("passes cache-control %s", async (value) => {
    cacheControl = value;
    const result = await check();
    expect(result.stderr).toBe("");
    expect(result.stdout).toBe(`ok: update ${ID} for runtime 4, 1 files, ${value}\n`);
  });

  it("asks every file with iOS's default user agent, as expo-updates on a device does", async () => {
    cacheControl = "no-cache";
    requests.length = 0;
    const result = await check();
    expect(result.code).toBe(0);
    expect(requests).toHaveLength(2);
    for (const { agent } of requests) expect(agent).toMatch(IOS);
    expect(requests[0].platform).toBe("ios");
  });

  // Pages runs the Browser Integrity Check on custom domains too, and it can't be switched off: a device it refuses stays on its
  // embedded bundle, so the check fails where Node's own agent would still be served.
  it.each([
    [
      "a challenge page",
      { path: "/runtime-4/manifest.json", status: 403, challenge: true },
      "answers iOS's user agent with a challenge (HTTP 403)",
    ],
    [
      "a challenge beside a 200",
      { path: "/runtime-4/manifest.json", status: 200, challenge: true },
      "with a challenge (HTTP 200)",
    ],
    [
      "a bare 403",
      { path: "/runtime-4/manifest.json", status: 403, challenge: false },
      "HTTP 403 for iOS's user agent",
    ],
    [
      "a 403 for the bundle",
      { path: `/runtime-4/${ID}/${RUNTIMES[4].bundlePath}`, status: 403, challenge: false },
      "HTTP 403 for iOS's user agent",
    ],
  ])("fails when the host refuses iOS's user agent with %s", async (_, refusal, message) => {
    cacheControl = "no-cache";
    refuse = { ...refusal, agent: IOS };
    try {
      const result = await check();
      expect(result.code).toBe(1);
      expect(result.stderr).toContain(message);
    } finally {
      refuse = null;
    }
  });

  it.each(["public, max-age=0, must-revalidate", "no-cache-later", undefined])(
    "fails with cache-control %s",
    async (value) => {
      cacheControl = value;
      const result = await check();
      expect(result.code).toBe(1);
      expect(result.stderr).toContain(`cache-control is ${value ?? null}, without no-cache`);
    },
  );

  it("checks Android's runtime as an Android device asks: expo-platform android, OkHttp's user agent", async () => {
    cacheControl = "no-cache";
    requests.length = 0;
    const result = await check({ platform: "android" });
    expect(result.stderr).toBe("");
    expect(result.stdout).toBe(`ok: update ${ID} for runtime a1, 1 files, no-cache\n`);
    expect(requests.map(({ url: path }) => path)).toEqual([
      "/runtime-a1/manifest.json",
      `/runtime-a1/${ID}/${RUNTIMES.a1.bundlePath}`,
    ]);
    for (const { agent } of requests) expect(agent).toMatch(OKHTTP);
    expect(requests[0].platform).toBe("android");
  });

  it.each([
    [
      "a challenge page",
      { path: "/runtime-a1/manifest.json", status: 403, challenge: true },
      "answers Android's user agent with a challenge (HTTP 403)",
    ],
    [
      "a challenge beside a 200",
      { path: "/runtime-a1/manifest.json", status: 200, challenge: true },
      "with a challenge (HTTP 200)",
    ],
    [
      "a bare 403",
      { path: "/runtime-a1/manifest.json", status: 403, challenge: false },
      "HTTP 403 for Android's user agent",
    ],
    [
      "a 403 for the bundle",
      { path: `/runtime-a1/${ID}/${RUNTIMES.a1.bundlePath}`, status: 403, challenge: false },
      "HTTP 403 for Android's user agent",
    ],
  ])("fails when the host refuses OkHttp's user agent with %s", async (_, refusal, message) => {
    cacheControl = "no-cache";
    refuse = { ...refusal, agent: OKHTTP };
    try {
      const result = await check({ platform: "android" });
      expect(result.code).toBe(1);
      expect(result.stderr).toContain(message);
    } finally {
      refuse = null;
    }
  });

  it("fails on an update whose bundle is another platform's", async () => {
    cacheControl = "no-cache";
    const asAndroid = await check({ platform: "android", runtime: "x1" });
    expect(asAndroid.code).toBe(1);
    expect(asAndroid.stderr).toContain(`launch asset ${ID}/_expo/static/js/ios/entry-1.hbc isn't Android's bundle`);
    const asIos = await check({ platform: "ios", runtime: "a1" });
    expect(asIos.code).toBe(1);
    expect(asIos.stderr).toContain("isn't iOS's bundle");
  });

  // release.sh checks against the exported commit's certificate, after scripts/build-record.mjs --check proved it is the one the
  // runtime's binaries carry: an update signed with another key fails here, as those binaries would refuse it.
  it.each([
    ["ios", "5"],
    ["android", "a2"],
  ])("fails on a %s update signed with a key other than the certificate's", async (platform, runtime) => {
    cacheControl = "no-cache";
    const result = await check({ platform, runtime });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("signature doesn't verify");
  });

  it("checks a fix for the Windows app's page, file by file", async () => {
    cacheControl = "no-cache";
    const good = await check({ platform: "windows", runtime: "w2.0.0" });
    expect(good.stderr).toBe("");
    expect(good.stdout).toBe(`ok: update ${ID} for runtime w2.0.0, 1 files, no-cache\n`);
    expect((await check({ platform: "windows", runtime: "w2.0.1" })).stderr).toContain("index.html: hash differs");
  });

  it("refuses a platform it doesn't know", async () => {
    const result = await check({ platform: "web", runtime: "4" });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("usage: update-check.mjs [--platform <ios|android|windows>]");
  });
});
