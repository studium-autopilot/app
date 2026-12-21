import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  apkSigners,
  badging,
  jarSigners,
  licenceListProblems,
  libraryProblems,
  loadAlignment,
  metaData,
  nativeNames,
  RELEASE,
  releaseGradle,
  releaseGradleProperties,
  shippedModules,
  signerProblem,
  unlistedPermissions,
  usedPermissions,
  zipEntries,
} from "./android-release.mjs";
import { zip } from "./zip-testing.mjs";

const UPLOAD = RELEASE.uploadCertificateSha256;
const OTHER = "ab".repeat(32);

/** A 64-bit ELF file with one PT_LOAD segment per alignment. */
function elf(...aligns) {
  const phoff = 64;
  const file = Buffer.alloc(phoff + aligns.length * 56);
  file.writeUInt32BE(0x7f454c46, 0);
  file[4] = 2;
  file.writeBigUInt64LE(BigInt(phoff), 0x20);
  file.writeUInt16LE(56, 0x36);
  file.writeUInt16LE(aligns.length, 0x38);
  aligns.forEach((align, i) => {
    file.writeUInt32LE(1, phoff + i * 56);
    file.writeBigUInt64LE(BigInt(align), phoff + i * 56 + 0x30);
  });
  return file;
}

describe("the release's Gradle block", () => {
  const generated =
    "android {\n  buildTypes {\n    release {\n      signingConfig signingConfigs.debug\n    }\n  }\n}\n";

  it("sets the versionCode and signs the release with the upload key, its password read from its file by Gradle", () => {
    const gradle = releaseGradle(generated, 12);
    expect(gradle.startsWith(generated.trimEnd())).toBe(true);
    expect(gradle).toContain("defaultConfig { versionCode 12 }");
    expect(gradle).toContain("buildTypes { release { signingConfig signingConfigs.upload } }");
    expect(gradle).toContain('new File(saKeyDir, "upload-key.password").text.trim()');
    expect(gradle).toContain('System.getenv("SA_ANDROID_KEY_DIR")');
  });

  it("refuses a second block, a project without the debug signing it replaces, and a versionCode Play can't take", () => {
    expect(() => releaseGradle(releaseGradle(generated, 1), 2)).toThrow(/release block already/);
    expect(() => releaseGradle("android {}\n", 1)).toThrow(/no release signing/);
    for (const code of [0, -1, 1.5, NaN]) expect(() => releaseGradle(generated, code)).toThrow(/versionCode/);
  });
});

describe("the signature check", () => {
  it("reads apksigner's and keytool's signer digests", () => {
    const apksigner = `Verifies\nVerified using v2 scheme (APK Signature Scheme v2): true\nNumber of signers: 1\nSigner #1 certificate DN: CN=x\nSigner #1 certificate SHA-256 digest: ${UPLOAD}\nSigner #1 certificate SHA-1 digest: ${"cd".repeat(20)}\n`;
    expect(apkSigners(apksigner)).toEqual([UPLOAD]);
    // apksigner 37's own lines, one signer per scheme.
    const schemes = `Number of signers: 1\nV2 Signer: certificate DN: CN=x\nV2 Signer: certificate SHA-256 digest: ${UPLOAD}\nV3 Signer: certificate SHA-256 digest: ${UPLOAD}\n`;
    expect(apkSigners(schemes)).toEqual([UPLOAD]);
    expect(apkSigners(`${schemes}V3 Signer: certificate SHA-256 digest: ${OTHER}\n`)).toEqual([UPLOAD, OTHER]);
    const colons = UPLOAD.toUpperCase().match(/../g).join(":");
    const keytool = `Signer #1:\n\nCertificate #1:\nOwner: CN=x\nCertificate fingerprints:\n\t SHA1: ${"CD:".repeat(19)}CD\n\t SHA256: ${colons}\n`;
    expect(jarSigners(keytool)).toEqual([UPLOAD]);
  });

  it("passes the upload key alone and refuses another key, a second signer or none", () => {
    expect(signerProblem("the APK", [UPLOAD])).toBeNull();
    expect(signerProblem("the APK", [OTHER])).toMatch(`signed by ${OTHER}, not the upload key ${UPLOAD}`);
    expect(signerProblem("the AAB", [UPLOAD, OTHER])).toMatch(/not the upload key/);
    expect(signerProblem("the AAB", [])).toMatch(/no signer found/);
  });

  it("names a 64-character hex digest as the upload key's", () => {
    expect(UPLOAD).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("the permission allowlist", () => {
  const dump =
    "package: io.github.pdotwalt.studiumautopilot\n" +
    "permission: io.github.pdotwalt.studiumautopilot.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION\n" +
    "uses-permission: name='android.permission.INTERNET'\n" +
    "uses-permission: name='android.permission.READ_EXTERNAL_STORAGE' maxSdkVersion='32'\n" +
    "uses-permission-sdk-23: name='android.permission.CAMERA'\n";

  it("reads every permission the app asks for, also with a maximum SDK or for SDK 23", () => {
    expect(usedPermissions(dump)).toEqual([
      "android.permission.INTERNET",
      "android.permission.READ_EXTERNAL_STORAGE",
      "android.permission.CAMERA",
    ]);
  });

  it("refuses what the allowlist doesn't name, and gives each listed permission a reason", () => {
    expect(unlistedPermissions(usedPermissions(dump))).toEqual([
      "android.permission.CAMERA",
      "android.permission.READ_EXTERNAL_STORAGE",
    ]);
    expect(unlistedPermissions(["android.permission.INTERNET"])).toEqual([]);
    for (const [name, reason] of Object.entries(RELEASE.permissions))
      expect({ name, reason: reason.length > 20 }).toEqual({ name, reason: true });
  });
});

describe("the manifest facts", () => {
  it("reads the package and versionCode", () => {
    const out =
      "package: name='io.github.pdotwalt.studiumautopilot' versionCode='3' versionName='1.0.2' platformBuildVersionName='16'\n";
    expect(badging(out)).toEqual({ package: "io.github.pdotwalt.studiumautopilot", versionCode: "3" });
  });

  it("reads meta-data values as strings, booleans as true or false", () => {
    const out = [
      "N: android=http://schemas.android.com/apk/res/android (line=2)",
      "  E: application (line=10)",
      "    E: meta-data (line=11)",
      '      A: http://schemas.android.com/apk/res/android:name(0x01010003)="expo.modules.updates.ENABLED" (Raw: "expo.modules.updates.ENABLED")',
      "      A: http://schemas.android.com/apk/res/android:value(0x01010024)=(type 0x12)0xffffffff",
      "    E: meta-data (line=12)",
      '      A: http://schemas.android.com/apk/res/android:name(0x01010003)="expo.modules.updates.EXPO_UPDATE_URL" (Raw: "expo.modules.updates.EXPO_UPDATE_URL")',
      '      A: http://schemas.android.com/apk/res/android:value(0x01010024)="https://u/runtime-a1/manifest.json" (Raw: "https://u/runtime-a1/manifest.json")',
      "    E: meta-data (line=13)",
      '      A: http://schemas.android.com/apk/res/android:name(0x01010003)="off" (Raw: "off")',
      "      A: http://schemas.android.com/apk/res/android:value(0x01010024)=(type 0x12)0x0",
      "    E: meta-data (line=14)",
      '      A: http://schemas.android.com/apk/res/android:name(0x01010003)="build-tools-37" (Raw: "build-tools-37")',
      "      A: http://schemas.android.com/apk/res/android:value(0x01010024)=true",
    ].join("\n");
    expect(metaData(out)).toEqual({
      "build-tools-37": "true",
      "expo.modules.updates.ENABLED": "true",
      "expo.modules.updates.EXPO_UPDATE_URL": "https://u/runtime-a1/manifest.json",
      off: "false",
    });
  });
});

describe("16 KB pages", () => {
  it("reads a zip's entries, stored and deflated", () => {
    const file = zip([
      { name: "a", data: Buffer.from("one") },
      { name: "b", data: Buffer.from("two two two"), deflate: true },
    ]);
    const [a, b] = zipEntries(file);
    expect([a.name, a.method, a.data().toString()]).toEqual(["a", 0, "one"]);
    expect([b.name, b.method]).toEqual(["b", 8]);
  });

  it("takes the smallest alignment of the loadable segments", () => {
    expect(loadAlignment(elf(16384, 65536))).toBe(16384);
    expect(loadAlignment(elf(65536, 4096))).toBe(4096);
    expect(() => loadAlignment(Buffer.alloc(64))).toThrow(/not a 64-bit ELF/);
  });

  it("passes 64-bit libraries aligned to 16 KB in an APK and an AAB, and skips 32-bit ones", () => {
    const apk = zip([
      { name: "lib/arm64-v8a/libok.so", data: elf(16384) },
      { name: "lib/x86_64/libok.so", data: elf(65536) },
      { name: "lib/armeabi-v7a/libold.so", data: Buffer.from("32-bit, 4 KB pages") },
    ]);
    expect(libraryProblems(apk, true)).toEqual({ problems: [], checked: 2 });
    const aab = zip([{ name: "base/lib/arm64-v8a/libok.so", data: elf(16384), deflate: true }]);
    expect(libraryProblems(aab, false)).toEqual({ problems: [], checked: 1 });
  });

  it("names a library aligned to 4 KB, one compressed in the APK, and an APK without any", () => {
    const apk = zip([
      { name: "lib/arm64-v8a/libpdfium.so", data: elf(4096) },
      { name: "lib/x86_64/libz.so", data: elf(16384), deflate: true },
    ]);
    expect(libraryProblems(apk, true).problems).toEqual([
      "lib/arm64-v8a/libpdfium.so: ELF segments aligned to 4096 bytes, not 16 KB",
      "lib/x86_64/libz.so is compressed: Android maps it from the APK only stored",
    ]);
    expect(libraryProblems(zip([{ name: "classes.dex", data: Buffer.from("dex") }]), true).problems).toEqual([
      "no 64-bit library found: nothing was checked for 16 KB pages",
    ]);
  });
});

describe("the licence list", () => {
  const module = (group, name, version, files) => ({ group, name, version, files, poms: [] });
  const report = [
    module("androidx.core", "core", "1.18.0", ["D:/gradle/caches/core-1.18.0.aar", "D:/gradle/transforms/classes.jar"]),
    module("androidx.compose.ui", "ui", "1.12.1", []),
    module("host.exp.exponent", "expo.modules.sqlite", "58.0.15", [
      "D:/app/node_modules/expo-sqlite/local-maven-repo/x.aar",
    ]),
    module("com.squareup.okio", "okio-jvm", "3.16.0", ["/home/u/.gradle/okio-jvm-3.16.0.jar"]),
  ];
  const shipped = shippedModules(report);
  const origins = { "libappmodules.so": "react-native" };
  const packages = new Set(["react-native", "expo-sqlite"]);
  const check = (listed, apkNative = ["libappmodules.so", "libpdfium.so"], more = {}) =>
    licenceListProblems({
      shipped,
      listed: new Map(listed),
      apkNative: new Set(apkNative),
      artifactNative: new Set(["libpdfium.so"]),
      origins,
      packages,
      ...more,
    });
  const all = [
    ["androidx.core:core", "1.18.0"],
    ["com.squareup.okio:okio-jvm", "3.16.0"],
  ];

  it("counts the modules with files outside node_modules: not a Multiplatform root or a BOM, not an Expo package's own AAR", () => {
    expect([...shipped]).toEqual(all);
  });

  it("reads the native libraries of an APK's lib/ and an AAR's jni/", () => {
    const apk = zip([
      { name: "lib/x86/liba.so", data: Buffer.from("") },
      { name: "lib/arm64-v8a/liba.so", data: Buffer.from("") },
      { name: "lib/x86/b.txt", data: Buffer.from("") },
    ]);
    expect([...nativeNames(apk, "lib")]).toEqual(["liba.so"]);
    expect([...nativeNames(zip([{ name: "jni/x86_64/libpdfium.so", data: Buffer.from("") }]), "jni")]).toEqual([
      "libpdfium.so",
    ]);
  });

  it("passes a list of exactly what ships", () => {
    expect(check(all)).toEqual({ maven: [], native: [] });
  });

  it("refuses a module added, dropped or at another version", () => {
    expect(check([all[0]]).maven).toEqual(["com.squareup.okio:okio-jvm 3.16.0 ships but isn't listed"]);
    expect(check([...all, ["com.example:gone", "1.0"]]).maven).toEqual([
      "com.example:gone 1.0 is listed but doesn't ship",
    ]);
    expect(check([all[0], ["com.squareup.okio:okio-jvm", "3.15.0"]]).maven).toEqual([
      "com.squareup.okio:okio-jvm ships at 3.16.0, listed at 3.15.0",
    ]);
  });

  it("refuses a native library from no artifact without its package, a package the list lacks, and an origin that doesn't ship", () => {
    expect(check(all, ["libappmodules.so", "libpdfium.so", "libnew.so"]).native).toEqual([
      "libnew.so comes from no Maven artifact and nativeLibraries doesn't name it",
    ]);
    expect(check(all, undefined, { packages: new Set() }).native).toEqual([
      "libappmodules.so: nativeLibraries names react-native, which licenses.json doesn't list",
    ]);
    expect(check(all, ["libpdfium.so"]).native).toEqual([
      "nativeLibraries names libappmodules.so, which doesn't ship or comes from a Maven artifact",
    ]);
  });

  it("names, for each native library android-release.json lists, a package of licenses.json", () => {
    const listed = new Set(
      JSON.parse(readFileSync(new URL("../apps/mobile/assets/licenses.json", import.meta.url), "utf8")).packages.map(
        (row) => row.name,
      ),
    );
    expect(Object.values(RELEASE.nativeLibraries).filter((name) => !listed.has(name))).toEqual([]);
  });

  it("replaces or appends org.gradle.jvmargs in gradle.properties cleanly", () => {
    expect(releaseGradleProperties("foo=1\norg.gradle.jvmargs=-Xmx2g\nbar=2\n")).toBe(
      "foo=1\norg.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=1g\nbar=2\n",
    );
    expect(releaseGradleProperties("foo=1\n")).toBe("foo=1\norg.gradle.jvmargs=-Xmx3g -XX:MaxMetaspaceSize=1g\n");
  });
});
