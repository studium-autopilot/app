import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { mergeRecord } from "./build-record.mjs";

const script = fileURLToPath(new URL("./build-record.mjs", import.meta.url));
const folders = [];
afterEach(() => folders.splice(0).forEach((folder) => rmSync(folder, { recursive: true, force: true })));

const IOS_BUILD = { commit: "1111111", fingerprint: "ios-fp", certificate: "ios-cert", built: "2026-12-01T10:00:00+01:00" };
const ANDROID_BUILD = { commit: "2222222", fingerprint: "android-fp", certificate: "android-cert", built: "2026-12-06T10:00:00+01:00" };

/** A record as release.sh on main wrote it for an iOS build: one platform's fingerprint, the build's commit and time on top. */
const mainIosRecord = { commit: "1111111", fingerprints: { ios: "ios-fp" }, built: "2026-12-01T10:00:00+01:00" };
/** A record from before the per-platform fingerprints, given its iOS fingerprint by hand (docs/device-setup.md › Runtime versions). */
const legacyRecord = { commit: "0000000", fingerprint: "combined-fp", built: "2026-11-20T10:00:00+01:00", fingerprints: { ios: "ios-fp" } };

describe("mergeRecord", () => {
  it("starts a record with the platform's fingerprint and build", () => {
    expect(mergeRecord(undefined, "ios", IOS_BUILD)).toEqual({
      fingerprints: { ios: "ios-fp" },
      certificates: { ios: "ios-cert" },
      builds: { ios: { commit: "1111111", built: "2026-12-01T10:00:00+01:00" } },
    });
  });

  it("keeps the iOS fingerprint and build when Android's is added (F-3)", () => {
    const ios = mergeRecord(undefined, "ios", IOS_BUILD);
    expect(mergeRecord(ios, "android", ANDROID_BUILD)).toEqual({
      fingerprints: { ios: "ios-fp", android: "android-fp" },
      certificates: { ios: "ios-cert", android: "android-cert" },
      builds: {
        ios: { commit: "1111111", built: "2026-12-01T10:00:00+01:00" },
        android: { commit: "2222222", built: "2026-12-06T10:00:00+01:00" },
      },
    });
  });

  it("keeps the Android fingerprint and build when iOS's is added", () => {
    const android = mergeRecord(undefined, "android", ANDROID_BUILD);
    const both = mergeRecord(android, "ios", IOS_BUILD);
    expect(both.fingerprints).toEqual({ android: "android-fp", ios: "ios-fp" });
    expect(both.certificates).toEqual({ android: "android-cert", ios: "ios-cert" });
    expect(both.builds.android).toEqual({ commit: "2222222", built: "2026-12-06T10:00:00+01:00" });
  });

  it("moves the top-level commit and time of a record main wrote to its iOS build, and keeps them there", () => {
    const merged = mergeRecord(mainIosRecord, "android", ANDROID_BUILD);
    expect(merged).toEqual({
      fingerprints: { ios: "ios-fp", android: "android-fp" },
      certificates: { android: "android-cert" },
      builds: {
        ios: { commit: "1111111", built: "2026-12-01T10:00:00+01:00" },
        android: { commit: "2222222", built: "2026-12-06T10:00:00+01:00" },
      },
    });
    expect(mergeRecord(merged, "android", { ...ANDROID_BUILD, commit: "3333333" }).builds.ios).toEqual(merged.builds.ios);
  });

  it("keeps the combined fingerprint of a record from before the per-platform ones, and every key it doesn't know", () => {
    const merged = mergeRecord({ ...legacyRecord, note: "kept" }, "android", ANDROID_BUILD);
    expect(merged.fingerprint).toBe("combined-fp");
    expect(merged.note).toBe("kept");
    expect(merged.fingerprints).toEqual({ ios: "ios-fp", android: "android-fp" });
    expect(merged.builds.ios).toEqual({ commit: "0000000", built: "2026-11-20T10:00:00+01:00" });
  });

  it("replaces only the same platform's entries on a rebuild", () => {
    const both = mergeRecord(mergeRecord(undefined, "ios", IOS_BUILD), "android", ANDROID_BUILD);
    const rebuilt = mergeRecord(both, "ios", { ...IOS_BUILD, commit: "4444444", built: "2026-12-07T10:00:00+01:00" });
    expect(rebuilt.builds).toEqual({
      ios: { commit: "4444444", built: "2026-12-07T10:00:00+01:00" },
      android: { commit: "2222222", built: "2026-12-06T10:00:00+01:00" },
    });
    expect(rebuilt.fingerprints).toEqual(both.fingerprints);
    const newKey = mergeRecord(both, "android", { ...ANDROID_BUILD, certificate: "new-cert" });
    expect(newKey.certificates).toEqual({ ios: "ios-cert", android: "new-cert" });
  });

  it("refuses a platform it doesn't know", () => {
    expect(() => mergeRecord(undefined, "web", IOS_BUILD)).toThrow('platform must be ios or android, not "web"');
  });
});

// Two throwaway certificates (openssl req -x509 -newkey ec), and their digests as `openssl x509 -outform der | sha256sum` prints them.
const CERT_A = `-----BEGIN CERTIFICATE-----
MIIBeDCCAR+gAwIBAgIUavnKs3yE13dnPl0KmU5QHDVfsmAwCgYIKoZIzj0EAwIw
ETEPMA0GA1UEAwwGdGVzdCBhMCAXDTI2MTIwNTE3NDU1MloYDzIxMjYxMTExMTc0
NTUyWjARMQ8wDQYDVQQDDAZ0ZXN0IGEwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNC
AASgQFw9s53KZyPDkL2d87vK8sH2bU6mCcJhiNYGjx9MXYlWSKB6mVNs781NInSH
hQuQHShZJqLXO+ClxzUwffbbo1MwUTAdBgNVHQ4EFgQUCJNAey60jUmkGHvh3Fm8
emB4ATgwHwYDVR0jBBgwFoAUCJNAey60jUmkGHvh3Fm8emB4ATgwDwYDVR0TAQH/
BAUwAwEB/zAKBggqhkjOPQQDAgNHADBEAiAuGG88fp+HrRU4cHc8nsboWFLDwUqV
QTLzKfN6I0aHGQIgTUJxM4S4KHhc3kF2GQX1LUHjK2IMoFny6wCKf6GNJ7g=
-----END CERTIFICATE-----
`;
const CERT_B = `-----BEGIN CERTIFICATE-----
MIIBeDCCAR+gAwIBAgIUJGDfFkK9FN97BJEGdVOze/gIm+8wCgYIKoZIzj0EAwIw
ETEPMA0GA1UEAwwGdGVzdCBiMCAXDTI2MTIwNTE3NDU1MloYDzIxMjYxMTExMTc0
NTUyWjARMQ8wDQYDVQQDDAZ0ZXN0IGIwWTATBgcqhkjOPQIBBggqhkjOPQMBBwNC
AAT/2OEWZbVd3G8TIKa6pl11eGdfLNUI5K6UWwV/6bGW3ZJqniOX9DYVCl3uORq/
hH5f9ByFp/rRgKu9EHvUKAAro1MwUTAdBgNVHQ4EFgQUfJUS0cyVNll1iLwg1BNG
+iqRxJEwHwYDVR0jBBgwFoAUfJUS0cyVNll1iLwg1BNG+iqRxJEwDwYDVR0TAQH/
BAUwAwEB/zAKBggqhkjOPQQDAgNHADBEAiA66C2S9G4GqfVjFhT/6tLv/GU07pbx
x/+KPHYgdla4AAIgVN1XtfUG5lR5+093Ut6bV8xBl16e2MYS5n4ycRJi9W0=
-----END CERTIFICATE-----
`;
const DIGEST_A = "ae9cd88aef870e50aa46576f7ed92729a7eb8a9c76783b88de46c6ee147bcee9";
const DIGEST_B = "a76231173a45b10cc8aa9e5822953e5184187af7114b21bbc08df12a696210f4";

// A repo whose commits have certificate A, then B (a lost key's successor), then A again with CRLF line endings, then none.
const repo = mkdtempSync(join(tmpdir(), "build-record-repo-"));
afterAll(() => rmSync(repo, { recursive: true, force: true }));
const git = (...args) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false", ...args], { cwd: repo, encoding: "utf8" }).trim();
git("init", "-q");
git("config", "core.autocrlf", "false");
const commitWith = (pem) => {
  const file = join(repo, "apps", "mobile", "certs", "certificate.pem");
  if (pem === undefined) rmSync(file);
  else {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, pem);
  }
  git("add", "-A");
  git("commit", "-q", "--allow-empty", "-m", "c");
  return git("rev-parse", "HEAD");
};
const WITH_A = commitWith(CERT_A);
const WITH_B = commitWith(CERT_B);
const WITH_A_CRLF = commitWith(CERT_A.replaceAll("\n", "\r\n"));
const WITHOUT = commitWith(undefined);
git("branch", "swapped", WITH_B);
const TREE_B = git("rev-parse", `${WITH_B}^{tree}`);
const read = (file) => JSON.parse(readFileSync(file, "utf8"));

describe("build-record.mjs", () => {
  const record = (content) => {
    const folder = mkdtempSync(join(tmpdir(), "build-record-"));
    folders.push(folder);
    const file = join(folder, "builds", "runtime-6.json");
    if (content !== undefined) {
      mkdirSync(dirname(file));
      writeFileSync(file, `${JSON.stringify(content)}\n`);
    }
    return file;
  };
  const cli = (...args) => spawnSync(process.execPath, [script, ...args], { cwd: repo, encoding: "utf8" });
  const run = (file, build, platform) => cli(file, platform, build.commit, build.fingerprint, build.built);
  const iosBuild = { ...IOS_BUILD, commit: WITH_A };
  const androidBuild = { ...ANDROID_BUILD, commit: WITH_B };

  it("writes the record file, merging an Android build into iOS's, each with its commit's certificate", () => {
    const file = record();
    expect(run(file, iosBuild, "ios").status).toBe(0);
    expect(run(file, androidBuild, "android").status).toBe(0);
    expect(read(file)).toEqual(
      mergeRecord(mergeRecord(undefined, "ios", { ...iosBuild, certificate: DIGEST_A }), "android", { ...androidBuild, certificate: DIGEST_B }),
    );
    expect(existsSync(`${file}.new`)).toBe(false);
  });

  it("keeps the iOS part of a record main's release.sh wrote", () => {
    const file = record(mainIosRecord);
    expect(run(file, androidBuild, "android").status).toBe(0);
    const merged = read(file);
    expect(merged.fingerprints.ios).toBe("ios-fp");
    expect(merged.builds.ios.commit).toBe("1111111");
  });

  it("stops on a record it can't read, and on a commit without a certificate, and leaves the record as it was", () => {
    const file = record();
    run(file, iosBuild, "ios");
    const before = readFileSync(file, "utf8");
    expect(run(file, { ...androidBuild, commit: WITHOUT }, "android").status).not.toBe(0);
    expect(readFileSync(file, "utf8")).toBe(before);
    writeFileSync(file, "{ cut short");
    expect(run(file, androidBuild, "android").status).not.toBe(0);
    expect(readFileSync(file, "utf8")).toBe("{ cut short");
  });

  it("refuses to record a build commit that isn't a commit's full id, and leaves the record as it was", () => {
    const file = record();
    run(file, iosBuild, "ios");
    const before = readFileSync(file, "utf8");
    for (const commit of ["", "swapped", WITH_B.slice(0, 12)]) {
      const result = run(file, { ...androidBuild, commit }, "android");
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(`the build commit "${commit}" isn't the full id of a commit in this repo`);
      expect(readFileSync(file, "utf8")).toBe(before);
    }
  });

  it("records an Android build's versionCode, which only an Android build takes", () => {
    const file = record();
    expect(cli(file, "android", WITH_B, "android-fp", ANDROID_BUILD.built, "7").status).toBe(0);
    expect(read(file).builds.android).toEqual({ commit: WITH_B, built: ANDROID_BUILD.built, versionCode: 7 });
    const before = readFileSync(file, "utf8");
    for (const [platform, code] of [["ios", "8"], ["android", "0"], ["android", "07"], ["android", "x"]]) {
      expect(cli(file, platform, WITH_B, "android-fp", ANDROID_BUILD.built, code).status).toBe(2);
    }
    expect(readFileSync(file, "utf8")).toBe(before);
  });

  it("refuses a platform it doesn't know and a missing argument", () => {
    const file = record();
    expect(run(file, iosBuild, "web").status).toBe(2);
    expect(cli(file, "ios", "c", "f").status).toBe(2);
    expect(cli("--check", "publish", file, "ios", WITH_A).status).toBe(2);
    expect(cli("--check", "update", file, "ios").status).toBe(2);
  });
});

describe("build-record.mjs --check", () => {
  const record = (content) => {
    const folder = mkdtempSync(join(tmpdir(), "build-record-"));
    folders.push(folder);
    const file = join(folder, `runtime-${content?.builds?.android ? "a1" : "6"}.json`);
    if (content !== undefined) writeFileSync(file, `${JSON.stringify(content)}\n`);
    return file;
  };
  const check = (mode, file, platform, commit) =>
    spawnSync(process.execPath, [script, "--check", mode, file, platform, commit], { cwd: repo, encoding: "utf8" });
  const built = (platform, commit, certificate) => ({
    fingerprints: { [platform]: `${platform}-fp` },
    ...(certificate && { certificates: { [platform]: certificate } }),
    builds: { [platform]: { commit, built: "2026-12-01T10:00:00+01:00" } },
  });

  // After a lost key the new certificate's commit has the old runtime's fingerprint: the binaries of that runtime would refuse
  // every update signed by the new key without a word.
  it.each([
    ["ios", "runtime 6's ios binaries", "raise runtimeVersion and build"],
    ["android", "runtime a1's android binaries", "raise android.runtimeVersion and build"],
  ])("refuses a %s update whose commit has another certificate than the binaries, naming the fix", (platform, them, fix) => {
    const file = record(built(platform, WITH_A, DIGEST_A));
    const before = readFileSync(file, "utf8");
    const result = check("update", file, platform, WITH_B);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`${them} carry another certificate (apps/mobile/certs/certificate.pem of ${WITH_B.slice(0, 8)} is a76231173a45…, theirs ae9cd88aef87… (as at ${WITH_A.slice(0, 8)})): they would refuse this update without a word`);
    expect(result.stderr).toContain(`put back apps/mobile/certs/certificate.pem as at ${WITH_A.slice(0, 8)}`);
    expect(result.stderr).toContain(fix);
    expect(readFileSync(file, "utf8")).toBe(before);
  });

  it("refuses a build of a runtime whose binaries carry another certificate", () => {
    const result = check("build", record(built("ios", WITH_A, DIGEST_A)), "ios", WITH_B);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("runtime 6's ios binaries carry another certificate");
    expect(result.stderr).toContain("Raise runtimeVersion");
  });

  it("passes the binaries' own certificate, also with other line endings", () => {
    for (const commit of [WITH_A, WITH_A_CRLF]) {
      expect(check("update", record(built("ios", WITH_B, DIGEST_A)), "ios", commit)).toMatchObject({ status: 0, stdout: "", stderr: "" });
      expect(check("update", record(built("android", WITH_B, DIGEST_A)), "android", commit).status).toBe(0);
    }
  });

  // The records from before the certificates: the digest comes from the build's commit, never from today's tree.
  it.each([
    ["a record with builds", built("ios", WITH_A), "ios"],
    ["a record main's release.sh wrote", { ...mainIosRecord, commit: WITH_A }, "ios"],
    ["an Android record", built("android", WITH_A), "android"],
  ])("fills the certificate of %s from its build's commit, then checks against it", (_, content, platform) => {
    const file = record(content);
    const refused = check("update", file, platform, WITH_B);
    expect(refused.status).toBe(1);
    expect(refused.stdout).toContain(`recorded the ${platform} binaries' certificate ${DIGEST_A}, the one ${WITH_A} has`);
    expect(read(file)).toEqual({ ...content, certificates: { [platform]: DIGEST_A } });
    const passed = check("update", file, platform, WITH_A);
    expect(passed).toMatchObject({ status: 0, stdout: "" });
  });

  it.each([
    ["no build commit", { fingerprints: { ios: "ios-fp" } }, "has an ios build but neither its certificate nor its commit: add builds.ios.commit"],
    ["a build commit without a certificate", built("ios", WITHOUT), `${WITHOUT} has no apps/mobile/certs/certificate.pem`],
  ])("fails loudly for a record without the certificate and %s, and leaves it as it was", (_, content, message) => {
    const file = record(content);
    for (const mode of ["update", "build"]) {
      const result = check(mode, file, "ios", WITH_A);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(message);
      expect(read(file)).toEqual(content);
    }
  });

  // A build's commit is read again later: "" read git's index and a ref name whatever it pointed to then, so a swapped certificate
  // there passed without a word; a short id passed too, though a ref of that name would shadow it.
  it.each(
    [
      ["empty", ""],
      ["HEAD", "HEAD"],
      ["a branch", "swapped"],
      ["a short id", WITH_B.slice(0, 12)],
      ["a tree's id", TREE_B],
      ["an id the repo lacks", "0123456789abcdef0123456789abcdef01234567"],
    ].flatMap(([kind, commit]) => [
      [kind, "ios", "commit", commit, { commit, fingerprints: { ios: "ios-fp" }, built: "2026-10-01T10:00:00+02:00" }],
      [kind, "ios", "builds.ios.commit", commit, built("ios", commit)],
      [kind, "android", "builds.android.commit", commit, built("android", commit)],
    ]),
  )("fails loudly for a build commit that is %s, %s in %s, and leaves the record as it was", (_, platform, field, commit, content) => {
    const file = record(content);
    for (const mode of ["update", "build"]) {
      const result = check(mode, file, platform, WITH_B);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain(
        `the record's ${platform} build commit (${field}) "${commit}" isn't the full id of a commit in this repo: write the full id of ` +
          "the commit those binaries were built from",
      );
      expect(read(file)).toEqual(content);
    }
  });

  it("passes when there is no record, or none of the platform's builds in it", () => {
    expect(check("build", join(repo, "runtime-7.json"), "ios", WITH_A)).toMatchObject({ status: 0, stderr: "" });
    expect(check("update", record(built("android", WITH_B, DIGEST_B)), "ios", WITH_A)).toMatchObject({ status: 0, stderr: "" });
  });

  it("fails for a commit without a certificate, whatever the record", () => {
    expect(check("build", join(repo, "runtime-7.json"), "ios", WITHOUT).status).toBe(1);
  });
});
