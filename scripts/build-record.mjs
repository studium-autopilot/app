#!/usr/bin/env node
/**
 * Records a build in its runtime's record (`scripts/release.sh build`), next to what the record already holds, and checks a commit's
 * certificate against the one the runtime's binaries carry (`release.sh update` and `build`):
 *
 *   node scripts/build-record.mjs <record file> <ios|android> <commit> <fingerprint> <built> [<versionCode>]
 *   node scripts/build-record.mjs --check <update|build> <record file> <ios|android> <commit>
 *
 * Both run git in the current folder, which must be the repo with the commits (release.sh: the checkout it runs from).
 *
 * A record is `artifacts/builds/runtime-<n>.json` of the main checkout: per platform the native fingerprint its build had
 * (`fingerprints`, which `release.sh update` compares), the SHA-256 of the certificate its binaries check every update's signature
 * against (`certificates`: `apps/mobile/certs/certificate.pem` as the build's commit has it, the DER's hash, so line endings don't
 * count) and the commit and time of that build (`builds`), for Android with its versionCode, which the next one must exceed
 * (`scripts/build-order.mjs`). A build of one platform replaces only that platform's entries, so an
 * Android build never takes the iOS fingerprint away from a runtime, nor the other way round: without it every update of that
 * platform would be refused. Every other key stays, the combined `fingerprint` of a record from before the per-platform
 * fingerprints too. Such a record's `commit` and `built` are its iOS build's (every build was one then), so they move to
 * `builds.ios`.
 *
 * `--check` exits 1 when the commit's certificate isn't the one the record's binaries of the platform carry: they would refuse its
 * updates without a word, and the certificate isn't part of the fingerprint (adding it would change every installed binary's).
 * A record from before `certificates` gets the digest of the certificate its build's commit has, written into the file; a build
 * whose commit isn't known, or isn't the full id of a commit in the repo, fails. No record, or none of the platform's builds in
 * it, passes: nothing installed to compare with.
 */
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, X509Certificate } from "node:crypto";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const PLATFORMS = ["ios", "android"];
const MODES = ["update", "build"];
const CERTIFICATE = "apps/mobile/certs/certificate.pem";

/**
 * `record` (undefined when there is none yet) with `platform`'s build of `commit`, `fingerprint`, `certificate` and `built` in it,
 * and its `versionCode` when given.
 */
export function mergeRecord(record, platform, { commit, fingerprint, certificate, built, versionCode }) {
  if (!PLATFORMS.includes(platform)) throw new Error(`platform must be ios or android, not "${platform}"`);
  const { commit: oldCommit, built: oldBuilt, ...rest } = record ?? {};
  const legacy = oldCommit === undefined ? {} : { ios: { commit: oldCommit, built: oldBuilt } };
  return {
    ...rest,
    fingerprints: { ...rest.fingerprints, [platform]: fingerprint },
    certificates: { ...rest.certificates, [platform]: certificate },
    builds: {
      ...legacy,
      ...rest.builds,
      [platform]: { commit, built, ...(versionCode === undefined ? {} : { versionCode }) },
    },
  };
}

/** The SHA-256 of a PEM certificate's DER, in hex: what `openssl x509 -outform der | sha256sum` prints. */
function certificateDigest(pem) {
  return createHash("sha256").update(new X509Certificate(pem).raw).digest("hex");
}

/** The commit `platform`'s binaries in `record` were built from; a record main's release.sh wrote holds its iOS build's on top. */
function buildCommit(record, platform) {
  return record.builds?.[platform]?.commit ?? (platform === "ios" ? record.commit : undefined);
}

/**
 * The certificate digest `platform`'s binaries in `record` carry: `certificates.<platform>`, or for a record from before them the
 * one `certificateAt` gives for the build's commit, with `record` then holding it (`filled`: that commit). Undefined when the
 * record has no build of `platform`. Throws for a build whose certificate and commit are both unknown.
 */
function binariesCertificate(record, platform, certificateAt) {
  const recorded = record.certificates?.[platform];
  if (recorded) return { certificate: recorded, record };
  const commit = buildCommit(record, platform);
  if (commit === undefined) {
    if (record.fingerprints?.[platform] === undefined) return undefined;
    throw new Error(
      `the record has an ${platform} build but neither its certificate nor its commit: add builds.${platform}.commit, the commit ` +
        "those binaries were built from (their certificate is its apps/mobile/certs/certificate.pem)",
    );
  }
  const field = record.builds?.[platform]?.commit === undefined ? "commit" : `builds.${platform}.commit`;
  const certificate = certificateAt(buildCommitId(commit, `the record's ${platform} build commit (${field})`));
  return {
    certificate,
    record: { ...record, certificates: { ...record.certificates, [platform]: certificate } },
    filled: commit,
  };
}

/**
 * `commit` when it is the full id of a commit in the repo of the current folder, else throws naming `what`. A build's commit is
 * read again later, so it must name that one commit for good: "" is git's index, a ref name moves, and a short id may later be
 * shadowed by a ref of that name or grow ambiguous.
 */
function buildCommitId(commit, what) {
  let resolved;
  try {
    const args = ["rev-parse", "--verify", "--quiet", `${commit}^{commit}`];
    resolved = execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  } catch {
    // Not a commit in this repo; the check below says so.
  }
  if (!/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(commit) || resolved !== commit) {
    throw new Error(
      `${what} "${commit}" isn't the full id of a commit in this repo: write the full id of the commit those binaries were built ` +
        "from, as `git rev-parse <commit>^{commit}` prints it",
    );
  }
  return commit;
}

/** Why `mode` (update or build) of `commit`, whose certificate is `ours`, must not go on for binaries carrying `theirs`. */
function certificateRefusal(mode, { runtime, platform, commit, ours, theirs, builtFrom }) {
  const short = (hash) => hash.slice(0, 12);
  const them = `runtime ${runtime}'s ${platform} binaries`;
  const facts = `${CERTIFICATE} of ${commit.slice(0, 8)} is ${short(ours)}…, theirs ${short(theirs)}…${builtFrom ? ` (as at ${builtFrom.slice(0, 8)})` : ""}`;
  const raise = platform === "android" ? "android.runtimeVersion" : "runtimeVersion";
  if (mode === "update") {
    return (
      `${them} carry another certificate (${facts}): they would refuse this update without a word. Their updates need their ` +
      `certificate and its key${builtFrom ? `: put back ${CERTIFICATE} as at ${builtFrom.slice(0, 8)}` : ""}. A new certificate ` +
      `needs new binaries: raise ${raise} and build`
    );
  }
  return (
    `${them} carry another certificate (${facts}): a runtime's updates are signed with one key, so its binaries with the other ` +
    `certificate would refuse them without a word. Raise ${raise}`
  );
}

/** The digest of the certificate `commit` has in the repo of the current folder. */
function committedCertificate(commit) {
  let pem;
  try {
    pem = execFileSync("git", ["cat-file", "blob", `${commit}:${CERTIFICATE}`], { stdio: ["ignore", "pipe", "pipe"] });
  } catch {
    throw new Error(`${commit} has no ${CERTIFICATE} in this repo (or isn't in it)`);
  }
  return certificateDigest(pem);
}

function readRecord(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return undefined;
  }
}

/**
 * A whole file or the old one: a record cut short would stop every update of its runtime. The temporary name is this run's own,
 * so two runs (a build and an update's --check filling the same record) never write into one file.
 */
export function writeRecord(file, record) {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}-${randomBytes(6).toString("hex")}.new`;
  try {
    writeFileSync(temporary, `${JSON.stringify(record, null, 2)}\n`, { flag: "wx" });
    renameSync(temporary, file);
  } catch (error) {
    rmSync(temporary, { force: true });
    throw error;
  }
}

/** `--check`: exits 1 with the reason when `commit`'s certificate isn't the one the record's `platform` binaries carry. */
function check(mode, file, platform, commit) {
  const ours = committedCertificate(commit);
  const record = readRecord(file);
  const known = record && binariesCertificate(record, platform, committedCertificate);
  if (!known) return;
  if (known.filled) {
    writeRecord(file, known.record);
    console.log(
      `${basename(file)}: recorded the ${platform} binaries' certificate ${known.certificate}, the one ${known.filled} has`,
    );
  }
  if (known.certificate === ours) return;
  const runtime = basename(file).replace(/^runtime-(.*)\.json$/, "$1");
  console.error(
    certificateRefusal(mode, {
      runtime,
      platform,
      commit,
      ours,
      theirs: known.certificate,
      builtFrom: buildCommit(record, platform),
    }),
  );
  process.exit(1);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args[0] === "--check") {
    const [, mode, file, platform, commit, extra] = args;
    if (!commit || !MODES.includes(mode) || !PLATFORMS.includes(platform) || extra !== undefined) {
      console.error("usage: node scripts/build-record.mjs --check <update|build> <record file> <ios|android> <commit>");
      process.exit(2);
    }
    try {
      check(mode, file, platform, commit);
    } catch (error) {
      console.error(`${basename(file)}: ${error instanceof Error ? error.message : error}`);
      process.exit(1);
    }
  } else {
    const [file, platform, commit, fingerprint, built, code, extra] = args;
    const versionCode = code === undefined ? undefined : Number(code);
    const badCode = versionCode !== undefined && (!/^[1-9][0-9]*$/.test(code) || platform !== "android");
    if (!built || !PLATFORMS.includes(platform) || badCode || extra !== undefined) {
      console.error(
        "usage: node scripts/build-record.mjs <record file> <ios|android> <commit> <fingerprint> <built> [<versionCode>, android]",
      );
      process.exit(2);
    }
    const certificate = committedCertificate(buildCommitId(commit, "the build commit"));
    writeRecord(
      file,
      mergeRecord(readRecord(file), platform, { commit, fingerprint, certificate, built, versionCode }),
    );
  }
}
