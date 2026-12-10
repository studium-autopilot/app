#!/usr/bin/env node
/**
 * What App Store Connect accepts for a TestFlight build (`scripts/release.sh build` and `release.sh train` ask before building).
 * Once Apple has approved an App Store version, it takes no further builds of that version or a lower one; EAS still reports the
 * submission as finished, and the build only fails afterwards in Apple's processing. On 25.11.2026 build 7 (1.0.0) went that way
 * after 1.0.0 was released, and never showed in TestFlight.
 *
 * TestFlight is for Philip alone (one internal group, one tester, no public link, no external group) so Philip gets every new
 * version first while everyone else stays on the App Store's single version.
 *
 *   node scripts/testflight-check.mjs version <version>   exit 1 when Apple would refuse a build of <version>
 *   node scripts/testflight-check.mjs audience            exit 1 unless TestFlight has only Philip's one internal group
 *   node scripts/testflight-check.mjs upload <ISO time>   waits for the first upload since then; exit 1 unless Apple took it,
 *                                                         else prints the build number Apple gave it (the release ledger's)
 */
import { fileURLToPath } from "node:url";
import { APP_ID, ascRequest } from "./asc-api.mjs";

/** App Store states after approval: Apple has closed that version for new builds. */
const APPROVED = new Set([
  "ACCEPTED",
  "PENDING_DEVELOPER_RELEASE",
  "PENDING_APPLE_RELEASE",
  "PROCESSING_FOR_APP_STORE",
  "PROCESSING_FOR_DISTRIBUTION",
  "READY_FOR_SALE",
  "READY_FOR_DISTRIBUTION",
  "REPLACED_WITH_NEW_VERSION",
  "REMOVED_FROM_SALE",
  "DEVELOPER_REMOVED_FROM_SALE",
]);

/** Whether `version` is a dotted number such as "1.0.2", the only form Apple takes and these comparisons read. */
export const isDottedVersion = (version) => typeof version === "string" && /^[0-9]+(\.[0-9]+)*$/.test(version);

/** Compares dotted version strings by number: negative when `a` is lower. Both must be dotted numbers. */
export function compareVersions(a, b) {
  if (!isDottedVersion(a) || !isDottedVersion(b)) throw new Error(`can't compare versions "${a}" and "${b}": not dotted numbers`);
  const x = a.split(".").map(Number);
  const y = b.split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** Null when Apple takes a build of `version`, else why not. `versions` are the app's App Store versions' attributes. */
export function versionProblem(version, versions) {
  if (!isDottedVersion(version)) return `version "${version}" isn't a dotted number such as 1.0.2: App Store Connect refuses it`;
  // An approved version Apple lists in another form can't be ordered; it never blocks a dotted one.
  const approved = versions
    .filter((v) => APPROVED.has(v.appVersionState) || APPROVED.has(v.appStoreState))
    .map((v) => v.versionString)
    .filter(isDottedVersion)
    .sort(compareVersions);
  const newest = approved.at(-1);
  if (newest === undefined || compareVersions(version, newest) > 0) return null;
  return (
    `version ${version} isn't higher than ${newest}, which the App Store approved: Apple refuses every further build of it ` +
    `(ITMS 90186/90062) while EAS reports the submission as finished. Raise \`version\` in apps/mobile/app.config.ts ` +
    `(it doesn't change the runtime's fingerprint) and build that commit.`
  );
}

/** The build number of the first upload created at or after `since` (`uploads` newest first), or undefined. */
export function uploadBuild(uploads, since) {
  return uploads.filter((u) => Date.parse(u.attributes.createdDate) >= Date.parse(since)).at(-1)?.attributes.cfBundleVersion;
}

/**
 * The state of the first upload created at or after `since` (`uploads` are buildUploads, newest first): "pending" while Apple
 * still processes it or none is there yet, null once Apple took it, else why it failed.
 */
export function uploadProblem(uploads, since) {
  const ours = uploads.filter((u) => Date.parse(u.attributes.createdDate) >= Date.parse(since)).at(-1);
  if (!ours) return "pending";
  const { cfBundleShortVersionString: version, cfBundleVersion: build, state } = ours.attributes;
  if (state.state === "COMPLETE") return null;
  if (state.state !== "FAILED") return "pending";
  // Apple may fail an upload without listing errors.
  const errors = (state.errors ?? []).map((e) => `  ${e.code}: ${e.description}`).join("\n") || "  (Apple gave no reason)";
  return `App Store Connect refused ${version} (${build}), so it won't show in TestFlight:\n${errors}`;
}

/**
 * Null when TestFlight has only Philip's one internal group (no external group, no public link, 1 tester), else why not.
 * `groups` is `[{ name, isInternalGroup, publicLinkEnabled, testerCount }]`.
 */
export function audienceProblem(groups) {
  const external = groups.filter((g) => !g.isInternalGroup);
  if (external.length > 0) {
    const names = external.map((g) => `"${g.name}"`).join(", ");
    return `TestFlight has external group ${names}: only Philip's internal group is allowed so everyone else stays on the App Store version`;
  }
  const publicLink = groups.find((g) => g.publicLinkEnabled);
  if (publicLink) {
    return `TestFlight group "${publicLink.name}" has a public link enabled: disable it so only Philip tests pre-releases`;
  }
  if (groups.length === 0) return "TestFlight has no internal group for Philip";
  if (groups.length > 1) {
    const names = groups.map((g) => `"${g.name}"`).join(", ");
    return `TestFlight has ${groups.length} groups (${names}): keep only one internal group for Philip`;
  }
  if (groups[0].testerCount !== 1) {
    return `TestFlight group "${groups[0].name}" has ${groups[0].testerCount} testers, expected only Philip (1)`;
  }
  return null;
}

/** Reads every TestFlight beta group and its active tester count through `get(route)`. */
export async function fetchBetaGroups(get) {
  const groups = await get(`v1/apps/${APP_ID}/betaGroups?limit=50`);
  return Promise.all(
    groups.map(async (g) => {
      const testers = await get(`v1/betaGroups/${g.id}/betaTesters?limit=50&fields[betaTesters]=state`);
      return {
        name: g.attributes.name,
        isInternalGroup: Boolean(g.attributes.isInternalGroup),
        publicLinkEnabled: Boolean(g.attributes.publicLinkEnabled),
        testerCount: testers.length,
      };
    }),
  );
}

async function get(route) {
  const { status, ok, json } = await ascRequest("GET", route);
  if (!ok) throw new Error(`App Store Connect answered ${status} to ${route}: ${JSON.stringify(json)}`);
  return json.data;
}

async function main([what, value]) {
  if (what === "version" && value) {
    const versions = await get(`v1/apps/${APP_ID}/appStoreVersions?limit=200`);
    return versionProblem(value, versions.map((v) => v.attributes));
  }
  if (what === "audience" && value === undefined) {
    return audienceProblem(await fetchBetaGroups(get));
  }
  if (what === "upload" && !Number.isNaN(Date.parse(value ?? ""))) {
    // Apple has the result within a minute or two of the upload; EAS returns once it handed the build over.
    for (let wait = 0; wait < 30; wait++) {
      const uploads = await get(`v1/apps/${APP_ID}/buildUploads?limit=10`);
      const problem = uploadProblem(uploads, value);
      if (problem === null) console.log(uploadBuild(uploads, value));
      if (problem !== "pending") return problem;
      await new Promise((resolve) => setTimeout(resolve, 30_000));
    }
    return `App Store Connect shows no finished upload since ${value} after 15 minutes: check TestFlight by hand`;
  }
  console.error("usage: node scripts/testflight-check.mjs version <version> | audience | upload <ISO time>");
  process.exit(2);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problem = await main(process.argv.slice(2));
  if (problem) {
    console.error(problem);
    process.exit(1);
  }
}
