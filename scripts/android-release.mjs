#!/usr/bin/env node
/**
 * The Android release's two steps inside `scripts/android-release.sh` (run by `scripts/release.sh build --platform android`):
 *
 *   node scripts/android-release.mjs gradle <app/build.gradle> <versionCode>
 *   node scripts/android-release.mjs check <apk> <aab> <versionCode> <update url> <libraries.json> <export>
 *
 * `gradle` gives the generated project the build's versionCode and signs its release with the upload key (Play App Signing keeps
 * the app signing key): Gradle reads the key and its password from the folder SA_ANDROID_KEY_DIR names, at build time, so the
 * password is in no argument, no environment variable and no log.
 *
 * `check` refuses a release that must not reach Play, and prints one line per check: the APK and the AAB signed by the upload key
 * alone (its certificate's SHA-256 in `android-release.json`; another key is refused, since Play takes uploads only with the
 * registered one); the package, the versionCode and the update address the manifest names (`updates.ENABLED` true: no screenshot
 * build); every permission the merged manifest asks for listed in `android-release.json` with its reason; and 16 KB pages, which
 * Play requires: `zipalign -c -P 16` on the APK, and every 64-bit library's ELF segments aligned to 16 KB in both files; and the
 * licence list of the commit in <export>: licenses.android.json names every Maven module that ships, at its version
 * (<libraries.json>, from scripts/android-libraries.gradle in the same Gradle run), and each native library of the APK that no
 * artifact brings is named in `android-release.json`'s nativeLibraries with the package of licenses.json that builds it. Exit 1
 * names every check that failed. Tools: JAVA_HOME's keytool, jarsigner and java, the newest build-tools under ANDROID_HOME.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateRawSync } from "node:zlib";

export const RELEASE = JSON.parse(readFileSync(new URL("./android-release.json", import.meta.url), "utf8"));
const PACKAGE = "io.github.pdotwalt.studiumautopilot";
const PAGE = 16384;
/** Play's 16 KB rule is for 64-bit libraries; 32-bit devices keep 4 KB pages. */
const ABIS_64 = ["arm64-v8a", "x86_64"];
const MARK = "// @generated studium-autopilot release (scripts/android-release.mjs)";

const JVM_ARGS = "org.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=1g";

/** `gradle.properties` with the release JVM heap/metaspace sizing applied cleanly (replaces existing line or appends). */
export function releaseGradleProperties(contents) {
  return /^org\.gradle\.jvmargs=.*$/m.test(contents)
    ? contents.replace(/^org\.gradle\.jvmargs=.*$/m, JVM_ARGS)
    : `${contents.trimEnd()}\n${JVM_ARGS}\n`;
}

/** `build.gradle` with the release's versionCode and upload-key signing appended, after the generated `android {}` block. */
export function releaseGradle(contents, versionCode) {
  if (!Number.isInteger(versionCode) || versionCode < 1)
    throw new Error(`versionCode must be a whole number from 1, not ${versionCode}`);
  if (contents.includes(MARK)) throw new Error("build.gradle has the release block already: prebuild with --clean");
  if (!/signingConfig signingConfigs\.debug/.test(contents))
    throw new Error("build.gradle has no release signing to replace");
  return `${contents.trimEnd()}

${MARK}
def saKeyDir = System.getenv("SA_ANDROID_KEY_DIR")
if (!saKeyDir) throw new GradleException("SA_ANDROID_KEY_DIR is unset: build through scripts/release.sh build --platform android")
def saPassword = { new File(saKeyDir, "upload-key.password").text.trim() }
android {
  defaultConfig { versionCode ${versionCode} }
  signingConfigs {
    upload {
      storeFile new File(saKeyDir, "upload-key.p12")
      storeType "pkcs12"
      storePassword saPassword()
      keyAlias "upload"
      keyPassword saPassword()
    }
  }
  buildTypes { release { signingConfig signingConfigs.upload } }
}
`;
}

/**
 * The certificate SHA-256 digests apksigner names, lower-case hex, each once: it prints a signer per scheme ("V2 Signer: …",
 * "V3 Signer: …") or per number ("Signer #1 …").
 */
export function apkSigners(output) {
  const lines = output.matchAll(
    /^(?:Signer #\d+|V[\d.]+ Signer(?: #\d+)?):? certificate SHA-256 digest: ([0-9a-f]{64})\s*$/gm,
  );
  return [...new Set([...lines].map((match) => match[1]))];
}

/** The certificate SHA-256 digests `keytool -printcert -jarfile` names, lower-case hex without colons. */
export function jarSigners(output) {
  return [...output.matchAll(/^\s*SHA256: ((?:[0-9A-F]{2}:){31}[0-9A-F]{2})\s*$/gm)].map((match) =>
    match[1].replaceAll(":", "").toLowerCase(),
  );
}

/** Why `digests` (a file's signers) aren't the upload key alone, or null. */
export function signerProblem(what, digests, expected = RELEASE.uploadCertificateSha256) {
  if (digests.length === 1 && digests[0] === expected) return null;
  if (digests.length === 0) return `${what}: no signer found`;
  return `${what} is signed by ${digests.join(", ")}, not the upload key ${expected}: build with the upload key (docs/device-setup.md › Android)`;
}

/** The permissions `aapt2 dump permissions` says the app asks for (uses-permission, also -sdk-23). */
export function usedPermissions(output) {
  return [...output.matchAll(/^uses-permission(?:-sdk-23)?: name='([^']+)'/gm)].map((match) => match[1]);
}

/** Each permission the app asks for that `android-release.json` doesn't list. */
export function unlistedPermissions(used, listed = RELEASE.permissions) {
  return [...new Set(used)].filter((name) => !Object.hasOwn(listed, name)).sort();
}

/** `package` and `versionCode` from `aapt2 dump badging`. */
export function badging(output) {
  const line = /^package: (.*)$/m.exec(output)?.[1] ?? "";
  const attribute = (name) => new RegExp(`\\b${name}='([^']*)'`).exec(line)?.[1];
  return { package: attribute("name"), versionCode: attribute("versionCode") };
}

/** The `<meta-data>` name and value pairs of `aapt2 dump xmltree --file AndroidManifest.xml`. */
export function metaData(output) {
  const values = {};
  for (const block of output.split(/^\s*E: /m).filter((part) => part.startsWith("meta-data"))) {
    const name = /:name\([^)]*\)="([^"]*)"/.exec(block)?.[1];
    const value = /:value\([^)]*\)=(?:"([^"]*)"|\(type 0x12\)0x(\w+)|(\S+))/.exec(block);
    if (name === undefined || value === null) continue;
    values[name] = value[1] ?? (value[2] === undefined ? value[3] : String(value[2] !== "0"));
  }
  return values;
}

/** The zip's entries: name, method, local data offset and the stored bytes. Enough of the format for an APK or an AAB. */
export function zipEntries(zip) {
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error("not a zip file: no end of central directory");
  const count = zip.readUInt16LE(end + 10);
  let at = zip.readUInt32LE(end + 16);
  const entries = [];
  for (let i = 0; i < count; i++) {
    if (zip.readUInt32LE(at) !== 0x02014b50) throw new Error("zip central directory is broken");
    const method = zip.readUInt16LE(at + 10);
    const size = zip.readUInt32LE(at + 20);
    const nameLength = zip.readUInt16LE(at + 28);
    const local = zip.readUInt32LE(at + 42);
    const name = zip.toString("utf8", at + 46, at + 46 + nameLength);
    at += 46 + nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
    const offset = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
    entries.push({ name, method, offset, data: () => zip.subarray(offset, offset + size) });
  }
  return entries;
}

/** The smallest alignment of a 64-bit ELF file's loadable segments (PT_LOAD p_align). */
export function loadAlignment(elf) {
  if (elf.readUInt32BE(0) !== 0x7f454c46 || elf[4] !== 2) throw new Error("not a 64-bit ELF file");
  const phoff = Number(elf.readBigUInt64LE(0x20));
  const size = elf.readUInt16LE(0x36);
  const aligns = [];
  for (let i = 0; i < elf.readUInt16LE(0x38); i++) {
    const header = phoff + i * size;
    if (elf.readUInt32LE(header) === 1) aligns.push(Number(elf.readBigUInt64LE(header + 0x30)));
  }
  return Math.min(...aligns);
}

/** Each 64-bit library in an APK or AAB (`lib/<abi>/` or `base/lib/<abi>/`) not aligned to 16 KB, and how many were checked. */
export function libraryProblems(zip, apk) {
  const problems = [];
  let checked = 0;
  for (const entry of zipEntries(zip)) {
    const match = /^(?:base\/)?lib\/([^/]+)\/[^/]+\.so$/.exec(entry.name);
    if (!match || !ABIS_64.includes(match[1])) continue;
    checked++;
    if (apk && entry.method !== 0)
      problems.push(`${entry.name} is compressed: Android maps it from the APK only stored`);
    const elf = entry.method === 0 ? entry.data() : inflateRawSync(entry.data());
    const align = loadAlignment(elf);
    if (align < PAGE) problems.push(`${entry.name}: ELF segments aligned to ${align} bytes, not 16 KB`);
  }
  if (checked === 0) problems.push("no 64-bit library found: nothing was checked for 16 KB pages");
  return { problems, checked };
}

/**
 * The Maven modules the release ships, `group:name` → version, from scripts/android-libraries.gradle's report: those with files
 * outside node_modules. A module without files is a Kotlin Multiplatform root or a BOM (its `-android` module holds the code); one
 * inside node_modules is an Expo package's prebuilt AAR, listed as that npm package in licenses.json.
 */
export function shippedModules(report) {
  const ships = (module) =>
    module.files.length > 0 && !module.files.some((file) => /[\\/]node_modules[\\/]/.test(file));
  return new Map(report.filter(ships).map((module) => [`${module.group}:${module.name}`, module.version]));
}

/** The names of the native libraries in a zip's `<folder>/<abi>/`: an APK's `lib`, an AAR's `jni`. */
export function nativeNames(zip, folder) {
  const names = zipEntries(zip).map((entry) => new RegExp(`^${folder}/[^/]+/([^/]+\\.so)$`).exec(entry.name)?.[1]);
  return new Set(names.filter((name) => name !== undefined));
}

/**
 * Why the licence list isn't what the release ships. `maven`: a module `shipped` (`group:name` → version) that `listed`
 * (licenses.android.json's) lacks, holds at another version or holds without its shipping. `native`: a native library of the APK
 * from no artifact that `origins` (android-release.json's nativeLibraries) doesn't name with one of `packages` (licenses.json's),
 * and an origin that no longer ships or that an artifact brings.
 */
export function licenceListProblems({
  shipped,
  listed,
  apkNative,
  artifactNative,
  origins = RELEASE.nativeLibraries,
  packages,
}) {
  const maven = [];
  for (const [name, version] of shipped) {
    if (!listed.has(name)) maven.push(`${name} ${version} ships but isn't listed`);
    else if (listed.get(name) !== version) maven.push(`${name} ships at ${version}, listed at ${listed.get(name)}`);
  }
  for (const [name, version] of listed)
    if (!shipped.has(name)) maven.push(`${name} ${version} is listed but doesn't ship`);
  const native = [];
  for (const name of [...apkNative].sort()) {
    if (artifactNative.has(name)) continue;
    if (!Object.hasOwn(origins, name))
      native.push(`${name} comes from no Maven artifact and nativeLibraries doesn't name it`);
    else if (!packages.has(origins[name]))
      native.push(`${name}: nativeLibraries names ${origins[name]}, which licenses.json doesn't list`);
  }
  for (const name of Object.keys(origins).sort()) {
    if (!apkNative.has(name) || artifactNative.has(name))
      native.push(`nativeLibraries names ${name}, which doesn't ship or comes from a Maven artifact`);
  }
  return { maven, native };
}

/** The newest build-tools folder under ANDROID_HOME. */
function buildTools() {
  const home = process.env.ANDROID_HOME;
  if (!home)
    throw new Error("ANDROID_HOME is unset: source the Android env file first (docs/device-setup.md › Android)");
  const versions = readdirSync(join(home, "build-tools")).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  return join(home, "build-tools", versions.at(-1));
}

function javaTool(name) {
  const home = process.env.JAVA_HOME;
  if (!home) throw new Error("JAVA_HOME is unset: source the Android env file first");
  return join(home, "bin", name);
}

/** A tool's output; its exit code too, which some checks need. */
function run(command, args) {
  const result = spawnSync(command, args, { encoding: "utf8", maxBuffer: 64 << 20 });
  if (result.error) throw result.error;
  return { code: result.status, out: `${result.stdout}${result.stderr}` };
}

/** Every check of the release; the lines to print and whether all passed. */
export function checkRelease({ apk, aab, versionCode, url, libraries, work }) {
  const tools = buildTools();
  const lines = [];
  const failed = [];
  const note = (ok, line) => (ok ? lines : failed).push(`${ok ? "ok" : "FAIL"}: ${line}`);

  const apksigner = run(javaTool("java"), [
    "-jar",
    join(tools, "lib", "apksigner.jar"),
    "verify",
    "--print-certs",
    "--verbose",
    apk,
  ]);
  const apkProblem =
    apksigner.code === 0
      ? signerProblem("the APK", apkSigners(apksigner.out))
      : `apksigner refused the APK: ${apksigner.out.trim()}`;
  note(!apkProblem, apkProblem ?? `the APK is signed by the upload key alone (${RELEASE.uploadCertificateSha256})`);

  // Not -strict: it fails every self-signed certificate, and an upload key is one. A changed or unsigned entry still fails.
  const jarsigner = run(javaTool("jarsigner"), ["-J-Duser.language=en", "-verify", aab]);
  const printcert = run(javaTool("keytool"), ["-J-Duser.language=en", "-printcert", "-jarfile", aab]);
  const aabProblem =
    jarsigner.code !== 0 || !/^jar verified\./m.test(jarsigner.out) || /unsigned entries/.test(jarsigner.out)
      ? `jarsigner refused the AAB: ${jarsigner.out.trim().split("\n").slice(0, 3).join(" ")}`
      : signerProblem("the AAB", jarSigners(printcert.out));
  note(!aabProblem, aabProblem ?? "the AAB verifies and is signed by the upload key alone");

  const aapt2 = join(tools, "aapt2");
  const facts = badging(run(aapt2, ["dump", "badging", apk]).out);
  note(
    facts.package === PACKAGE && facts.versionCode === String(versionCode),
    `package ${facts.package}, versionCode ${facts.versionCode} (want ${PACKAGE}, ${versionCode})`,
  );
  const meta = metaData(run(aapt2, ["dump", "xmltree", "--file", "AndroidManifest.xml", apk]).out);
  const updates = meta["expo.modules.updates.ENABLED"];
  const address = meta["expo.modules.updates.EXPO_UPDATE_URL"];
  note(updates === "true" && address === url, `updates ${updates}, from ${address} (want true, ${url})`);

  const used = usedPermissions(run(aapt2, ["dump", "permissions", apk]).out);
  const unlisted = unlistedPermissions(used);
  note(
    used.length > 0 && unlisted.length === 0,
    unlisted.length === 0
      ? `${used.length} permissions, each in scripts/android-release.json: ${used.join(", ")}`
      : `permissions not in scripts/android-release.json: ${unlisted.join(", ")}. Block them (android.blockedPermissions in app.config.ts) or list them with the reason`,
  );

  const zipalign = run(join(tools, "zipalign"), ["-c", "-P", "16", "-v", "4", apk]);
  note(zipalign.code === 0, `zipalign -c -P 16 -v 4: ${zipalign.out.trim().split("\n").at(-1)}`);
  for (const [what, file] of [
    ["APK", apk],
    ["AAB", aab],
  ]) {
    const { problems, checked } = libraryProblems(readFileSync(file), what === "APK");
    note(
      problems.length === 0,
      problems.length === 0 ? `the ${what}'s ${checked} 64-bit libraries are 16 KB aligned` : problems.join("; "),
    );
  }

  // The licence list of the commit built (its export's assets), against what this build resolved and packed.
  const report = JSON.parse(readFileSync(libraries, "utf8"));
  const assets = (name) => {
    const file = join(work, "apps/mobile/assets", name);
    return existsSync(file) ? JSON.parse(readFileSync(file, "utf8")).packages : [];
  };
  const shipped = shippedModules(report);
  const apkNative = nativeNames(readFileSync(apk), "lib");
  const artifactNative = new Set(
    report.flatMap((module) =>
      module.files
        .filter((file) => file.endsWith(".aar"))
        .flatMap((file) => [...nativeNames(readFileSync(file), "jni")]),
    ),
  );
  const listed = new Map(assets("licenses.android.json").map((row) => [row.name, row.version]));
  const packages = new Set(assets("licenses.json").map((row) => row.name));
  const { maven, native } = licenceListProblems({ shipped, listed, apkNative, artifactNative, packages });
  note(
    maven.length === 0,
    maven.length === 0
      ? `licenses.android.json lists the ${shipped.size} Maven libraries the release ships`
      : `licenses.android.json isn't what ships: ${maven.join("; ")}. Rewrite it with \`node scripts/android-libraries.mjs ${libraries}\` and commit it`,
  );
  note(
    native.length === 0,
    native.length === 0
      ? `the APK's ${apkNative.size} native libraries come from those artifacts or from licenses.json's packages (nativeLibraries)`
      : `${native.join("; ")}: scripts/android-release.json's nativeLibraries names the package of licenses.json that builds each library from no artifact`,
  );
  return { lines: [...lines, ...failed], passed: failed.length === 0 };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [mode, ...args] = process.argv.slice(2);
  try {
    if (mode === "gradle" && (args.length === 2 || args.length === 3) && existsSync(args[0])) {
      writeFileSync(args[0], releaseGradle(readFileSync(args[0], "utf8"), Number(args[1])));
      if (args[2] && existsSync(args[2])) {
        writeFileSync(args[2], releaseGradleProperties(readFileSync(args[2], "utf8")));
      }
    } else if (mode === "check" && args.length === 6) {
      const [apk, aab, versionCode, url, libraries, work] = args;
      const { lines, passed } = checkRelease({ apk, aab, versionCode: Number(versionCode), url, libraries, work });
      console.log(lines.join("\n"));
      if (!passed) process.exit(1);
    } else {
      console.error("usage: node scripts/android-release.mjs gradle <app/build.gradle> <versionCode>");
      console.error(
        "       node scripts/android-release.mjs check <apk> <aab> <versionCode> <update url> <libraries.json> <export>",
      );
      process.exit(2);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
