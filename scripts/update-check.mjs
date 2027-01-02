#!/usr/bin/env node
// Checks a published over-the-air update the way expo-updates does on a device of one platform, without one:
//
//   node scripts/update-check.mjs [--platform <ios|android|windows>] <manifest url> [<update id> [<app dir>]]    (default: ios)
//
// The manifest must come with expo-protocol-version 1, cache-control no-cache (a cached manifest keeps devices on an old update;
// other directives beside it are fine), and an expo-signature with the keyid and alg of app.config.ts's codeSigningMetadata
// that the app's certs/certificate.pem verifies. Its runtimeVersion must be the runtime in the URL, its id the given one
// (release.sh: the update it just published), its launch asset the platform's bundle (an Android binary must never run iOS's),
// and every file it lists must have the hash it states. Every request carries the platform's expo-platform and the user agent
// the platform gives the app's requests, since expo-updates sets none: Cloudflare's Browser Integrity Check, which Pages runs
// and nobody can switch off, answers some default agents with 403 or a challenge page, and a device refused that way stays on
// its embedded bundle without a word. Exits non-zero on the first problem.
//
// Certificate and codeSigningMetadata come from <app dir>, by default this checkout's apps/mobile; release.sh passes the
// exported commit's, whose binaries the update is for, once scripts/build-record.mjs --check found its certificate to be the one
// those binaries carry: they refuse an update this certificate doesn't verify.
//
// A fix for the Windows app's page lists its files by path, SHA-256 in hex and size instead (update-manifest.mjs).
import { createHash, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { manifestHeaders, PLATFORMS } from "./update-agents.mjs";

const args = process.argv.slice(2);
const platform = args[0] === "--platform" ? args.splice(0, 2)[1] : "ios";
const [url, expectedId, appDir = fileURLToPath(new URL("../apps/mobile", import.meta.url))] = args;
if (!url || !(platform in PLATFORMS)) {
  throw new Error(
    "usage: update-check.mjs [--platform <ios|android|windows>] <manifest url> [<update id> [<app dir>]]",
  );
}
const { name, userAgent } = PLATFORMS[platform];
const certificate = readFileSync(join(appDir, "certs/certificate.pem"));
const config = readFileSync(join(appDir, "app.config.ts"), "utf8");
const metadata = /codeSigningMetadata:\s*\{\s*keyid:\s*"([^"]+)",\s*alg:\s*"([^"]+)"\s*\}/.exec(config);
if (!metadata) throw new Error("no codeSigningMetadata { keyid, alg } in app.config.ts");
const urlRuntime = /\/runtime-([^/]+)\/manifest\.json$/.exec(new URL(url).pathname)?.[1];
if (!urlRuntime) throw new Error(`${url}: not …/runtime-<n>/manifest.json`);
const headers = manifestHeaders(platform);

/** A GET as the device makes it; a Cloudflare challenge (cf-mitigated, also beside a 200) or any other non-2xx fails. */
async function get(target, extra = {}) {
  const answer = await fetch(target, {
    headers: {
      ...extra,
      "user-agent": userAgent,
    },
  });
  const mitigated = answer.headers.get("cf-mitigated");
  if (mitigated)
    throw new Error(`${target}: Cloudflare answers ${name}'s user agent with a ${mitigated} (HTTP ${answer.status})`);
  if (answer.status === 403) throw new Error(`${target}: HTTP 403 for ${name}'s user agent (Browser Integrity Check?)`);
  if (!answer.ok) throw new Error(`${target}: HTTP ${answer.status}`);
  return answer;
}

const response = await get(url, headers);
const body = await response.text();
const protocol = response.headers.get("expo-protocol-version");
if (protocol !== "1") throw new Error(`expo-protocol-version is ${protocol}`);
// The directive, not the whole header: Cloudflare Pages adds no-transform to a compressed answer by default
// (https://developers.cloudflare.com/pages/configuration/serving-pages/), and may keep it beside _headers' no-cache.
const cacheControl = response.headers.get("cache-control");
const directives = (cacheControl ?? "").split(",").map((directive) => directive.trim().toLowerCase());
if (!directives.includes("no-cache")) throw new Error(`cache-control is ${cacheControl}, without no-cache`);

// expo-signature is a structured-field dictionary: sig="…", keyid="…", alg="…".
const fields = Object.fromEntries(
  [...(response.headers.get("expo-signature") ?? "").matchAll(/(\w+)="([^"]*)"/g)].map((m) => [m[1], m[2]]),
);
if (!fields.sig) throw new Error("no expo-signature header");
if (fields.keyid !== metadata[1])
  throw new Error(`expo-signature keyid is ${fields.keyid}, app.config.ts says ${metadata[1]}`);
if (fields.alg !== metadata[2])
  throw new Error(`expo-signature alg is ${fields.alg}, app.config.ts says ${metadata[2]}`);
if (!verify("sha256", Buffer.from(body), certificate, Buffer.from(fields.sig, "base64")))
  throw new Error("signature doesn't verify");

const manifest = JSON.parse(body);
if (manifest.runtimeVersion !== urlRuntime)
  throw new Error(`manifest is for runtime ${manifest.runtimeVersion}, the URL for ${urlRuntime}`);
if (expectedId && manifest.id !== expectedId) throw new Error(`serves update ${manifest.id}, not ${expectedId}`);
// `expo export` puts each platform's bundle under _expo/static/js/<platform>/.
const files =
  platform === "windows"
    ? manifest.files.map((file) => ({
        url: `${manifest.id}/${file.path.split("/").map(encodeURIComponent).join("/")}`,
        hash: Buffer.from(file.sha256, "hex").toString("base64url"),
      }))
    : [manifest.launchAsset, ...manifest.assets];
if (platform === "windows" && manifest.platform !== "windows")
  throw new Error(`manifest is for ${manifest.platform}, not Windows`);
if (platform !== "windows" && !new URL(manifest.launchAsset.url, url).pathname.includes(`/static/js/${platform}/`)) {
  throw new Error(`launch asset ${manifest.launchAsset.url} isn't ${name}'s bundle`);
}
for (const asset of files) {
  const file = await get(new URL(asset.url, url));
  const hash = createHash("sha256")
    .update(Buffer.from(await file.arrayBuffer()))
    .digest("base64url");
  if (hash !== asset.hash) throw new Error(`${asset.url}: hash differs`);
}
console.log(`ok: update ${manifest.id} for runtime ${manifest.runtimeVersion}, ${files.length} files, ${cacheControl}`);
