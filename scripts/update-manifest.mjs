#!/usr/bin/env node
// Turns an `expo export --platform <ios|android>` folder into a signed over-the-air update (Expo Updates protocol 1):
//
//   node scripts/update-manifest.mjs <ios|android> <export dir> <expo public config json> <out dir> <commit> [<app dir>]
//   node scripts/update-manifest.mjs windows <web export dir> <expo public config json> <out dir> <commit> [<app dir>]
//
// The second makes an urgent fix of the Windows app's page, in the form its own loader reads (apps/desktop/src/main/pageUpdate):
// every file with its path, SHA-256 in hex and size, for `w` and the app's version. Signing and the site are the same.
//
// Writes <out>/<update id>/: the platform's bundle and assets as exported, manifest.json, and manifest.json.sig, the
// `expo-signature` header the update host sends with it (scripts/update-host.py). Prints the update id. The manifest carries the
// platform's runtime (`android.runtimeVersion` over the top level's, as release.sh reads it), so an update reaches only that
// platform's binaries. The private key stays on this PC; installed apps check the signature against apps/mobile/certs/certificate.pem
// and the files against the manifest's hashes.
//
// The manifest's `extra.release` names the commit (its full id) and the app version the update was made from, so the update site
// itself says what each runtime runs (`release.sh status`). expo-manifests reads only the keys of `extra` it names (`expoClient`,
// `expoGo`, `eas`, `scopeKey`), so devices pass over it; the signature covers it like the rest. The update's id stays the files' hash: the
// same files from two commits are one update on the devices.
//
// The signature header names the key id and algorithm the binaries expect (`updates.codeSigningMetadata`), and the signature is
// checked against the certificate they carry (`updates.codeSigningCertificate`, relative to <app dir>) before anything is written:
// signed with another key, every device would drop the update without a word. Without that config entry (an old commit, the tests)
// it is checked against the private key's own public half.
import { createHash, createPrivateKey, createPublicKey, sign, verify } from "node:crypto";
import { cpSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative, resolve } from "node:path";

const KEY = join(homedir(), ".studium-autopilot/code-signing/private-key.pem");
const [platform, exportDir, configFile, outDir, commit, appDir] = process.argv.slice(2);
if (!commit || !["ios", "android", "windows"].includes(platform)) {
  throw new Error(
    "usage: update-manifest.mjs <ios|android|windows> <export dir> <expo public config json> <out dir> <commit> [<app dir>]",
  );
}
if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error(`the commit must be a full commit id, not "${commit}"`);

const config = JSON.parse(readFileSync(configFile, "utf8"));
const { keyid = "main", alg = "rsa-v1_5-sha256" } = config.updates?.codeSigningMetadata ?? {};
// expo-updates verifies this one algorithm; a key id with a quote would break the header's structured field.
if (alg !== "rsa-v1_5-sha256")
  throw new Error(`updates.codeSigningMetadata.alg is ${alg}: expo-updates checks rsa-v1_5-sha256 only`);
if (!/^[A-Za-z0-9._-]+$/.test(keyid))
  throw new Error(`updates.codeSigningMetadata.keyid ${JSON.stringify(keyid)} is not a plain token`);
const certificate = config.updates?.codeSigningCertificate;
if (certificate && !appDir)
  throw new Error("the config names updates.codeSigningCertificate: give the app dir it is relative to");

/** JSON with every object's keys sorted, so the same config always hashes the same. */
const canonical = (value) =>
  Array.isArray(value)
    ? `[${value.map(canonical).join(",")}]`
    : value && typeof value === "object"
      ? `{${Object.keys(value)
          .sort()
          .map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`)
          .join(",")}}`
      : JSON.stringify(value);
const sha256 = (path) => createHash("sha256").update(readFileSync(join(exportDir, path)));
const slash = (path) => path.replaceAll("\\", "/");
/** The files' and the config's hash in the shape of an id (UUID). */
const idOf = (text) => {
  const hash = createHash("sha256").update(text).digest("hex");
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `4${hash.slice(13, 16)}`,
    `8${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ].join("-");
};

function phoneUpdate() {
  const runtimeVersion = config[platform]?.runtimeVersion ?? config.runtimeVersion;
  const exported = JSON.parse(readFileSync(join(exportDir, "metadata.json"), "utf8")).fileMetadata[platform];
  if (!exported) throw new Error(`${exportDir} holds no ${platform} export`);
  const { bundle, assets } = exported;
  // The same files and config give the same id, so publishing a commit twice changes nothing on the devices. The config is part of
  // it: the manifest embeds it (expo-constants reads it), and a changed config under an id a device already has would never arrive.
  const files = [{ path: slash(bundle), ext: "bundle" }, ...assets.map((a) => ({ path: slash(a.path), ext: a.ext }))];
  const hashes = files.map((f) => sha256(f.path).digest("base64url"));
  const configHash = createHash("sha256").update(canonical(config)).digest("base64url");
  const id = idOf(`${runtimeVersion}\n${hashes.join("\n")}\n${configHash}`);

  // Asset keys are the exported file names (Metro's content hash): expo-asset finds downloaded assets by them.
  const entry = (file, index) => ({
    hash: hashes[index],
    key: file.path.split("/").pop(),
    fileExtension: `.${file.ext}`,
    contentType:
      file.ext === "bundle" ? "application/javascript" : file.ext === "png" ? "image/png" : "application/octet-stream",
    url: `${id}/${file.path}`,
  });
  const [launchAsset, ...rest] = files.map(entry);
  const manifest = {
    id,
    createdAt: new Date().toISOString(),
    runtimeVersion,
    launchAsset,
    assets: rest,
    metadata: {},
    extra: { expoClient: config, release: { commit, version: config.version } },
  };
  return { id, paths: files.map((file) => file.path), manifest };
}

// The limits the app's loader has too (`manifest.ts`, `check.ts`): over them every PC would drop the fix without a word.
const WINDOWS_FILE_MAX = 25 * 1024 * 1024;
const WINDOWS_TOTAL_MAX = 30 * 1024 * 1024;

function windowsFix() {
  const runtimeVersion = `w${config.version}`;
  const files = readdirSync(exportDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name !== "metadata.json" && !entry.name.endsWith(".map"))
    .map((entry) => slash(relative(exportDir, join(entry.parentPath, entry.name))))
    .sort()
    .map((path) => ({ path, sha256: sha256(path).digest("hex"), size: statSync(join(exportDir, path)).size }));
  if (!files.some((file) => file.path === "index.html")) throw new Error(`${exportDir} holds no web export`);
  const large = files.find((file) => file.size > WINDOWS_FILE_MAX);
  const total = files.reduce((sum, file) => sum + file.size, 0);
  if (large || total > WINDOWS_TOTAL_MAX)
    throw new Error(`the page is too large for a fix: ${large ? large.path : `${total} bytes together`}`);
  const id = idOf([runtimeVersion, ...files.map((file) => `${file.sha256} ${file.path}`)].join("\n"));
  const release = { commit, version: config.version };
  const createdAt = new Date().toISOString();
  return {
    id,
    paths: files.map((file) => file.path),
    manifest: { id, platform, createdAt, runtimeVersion, files, extra: { release } },
  };
}

const update = platform === "windows" ? windowsFix() : phoneUpdate();
const { id, paths } = update;
const manifest = JSON.stringify(update.manifest);

const privateKey = createPrivateKey(readFileSync(KEY));
const signature = sign("sha256", Buffer.from(manifest), privateKey);
const publicKey = certificate
  ? createPublicKey(readFileSync(resolve(appDir, certificate)))
  : createPublicKey(privateKey);
if (!verify("sha256", Buffer.from(manifest), publicKey, signature)) {
  throw new Error(
    certificate
      ? `the signing key doesn't match ${certificate}: the binaries would refuse this update; use the key of their certificate`
      : "the signature doesn't verify with its own key",
  );
}

mkdirSync(join(outDir, id), { recursive: true });
for (const path of paths) cpSync(join(exportDir, path), join(outDir, id, path), { recursive: true });
writeFileSync(join(outDir, id, "manifest.json"), manifest);
writeFileSync(
  join(outDir, id, "manifest.json.sig"),
  `sig="${signature.toString("base64")}", keyid="${keyid}", alg="${alg}"`,
);
console.log(id);
