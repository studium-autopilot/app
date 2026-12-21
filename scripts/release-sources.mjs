/**
 * Where `release.sh status` reads what each channel runs (docs/release.md › Status): the live update manifests as a device asks for
 * them, App Store Connect with the agent's key (`asc-api.mjs`), the build records and the ledger in the main checkout's
 * `artifacts/builds`, and git. Reads only: GETs and local files, no login to Cloudflare or Expo.
 */
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { appVersion } from "../apps/desktop/scripts/installer.mjs";
import { fetchBetaGroups } from "./testflight-check.mjs";
import { manifestHeaders, PLATFORMS } from "./update-agents.mjs";

const PAGES = "https://updates.studium-autopilot.de";
const ORACLE = "https://studium.tail32828b.ts.net/updates";

/** Where binaries of `runtime` ask for updates: oracle up to runtime 3, Pages from runtime 4 and for every Android runtime. */
export function manifestUrl(runtime) {
  const host = /^[0-9]+$/.test(runtime) && Number(runtime) <= 3 ? ORACLE : PAGES;
  return `${host}/runtime-${runtime}/manifest.json`;
}

/** The runtime's live manifest as `platform`'s devices get it: `{ manifest }`, `{ none: true }` on a 404, else `{ error }`. */
export async function fetchManifest(platform, runtime, fetcher = fetch) {
  const url = manifestUrl(runtime);
  try {
    const answer = await fetcher(url, {
      headers: { ...manifestHeaders(platform), "user-agent": PLATFORMS[platform].userAgent },
    });
    if (answer.status === 404) return { none: true };
    if (!answer.ok) return { error: `${url}: HTTP ${answer.status}` };
    return { manifest: JSON.parse(await answer.text()) };
  } catch (error) {
    return { error: `${url}: ${error.message}` };
  }
}

/** The records in `dir` as `{ name, record }` (`runtime-<n>.json`, `runtime-a<n>.json`; copies such as `.bak-…` don't count). */
export function readRecords(dir) {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  return names
    .filter((name) => /^runtime-a?[0-9]+\.json$/.test(name))
    .map((name) => ({ name, record: JSON.parse(readFileSync(join(dir, name), "utf8")) }));
}

/** The app version and both runtimes `app.config.ts` gives at `configSource`; a runtime it doesn't state is undefined. */
export function configFacts(configSource) {
  return {
    version: appVersion(configSource),
    ios: /const RUNTIME_VERSION = "([0-9]+)"/.exec(configSource)?.[1],
    android: /^\s*runtimeVersion: "(a[0-9]+)"/m.exec(configSource)?.[1],
  };
}

/** App Store Connect's versions (each with its build), newest build and TestFlight groups; `{ error }` when it can't. */
export async function fetchAsc() {
  try {
    const { APP_ID, ascRequest } = await import("./asc-api.mjs");
    const get = async (route) => {
      const { status, ok, json } = await ascRequest("GET", route);
      if (!ok) throw new Error(`App Store Connect answered ${status} to ${route}`);
      return json;
    };
    const [versions, builds, groups] = await Promise.all([
      get(`v1/apps/${APP_ID}/appStoreVersions?limit=200&include=build&fields[builds]=version,uploadedDate`),
      get(
        `v1/builds?filter[app]=${APP_ID}&sort=-uploadedDate&limit=1&include=preReleaseVersion` +
          "&fields[builds]=version,uploadedDate,processingState,expired,preReleaseVersion&fields[preReleaseVersions]=version",
      ),
      fetchBetaGroups(async (route) => (await get(route)).data),
    ]);
    return { versions: joinVersions(versions), newest: joinNewest(builds), groups };
  } catch (error) {
    return { error: error.message };
  }
}

const included = (json, type, id) => json.included?.find((item) => item.type === type && item.id === id)?.attributes;

/** `appStoreVersions` with their builds: `{ versionString, state, build: { number, uploadedDate } | undefined }`. */
export function joinVersions(json) {
  return json.data.map(({ attributes, relationships }) => {
    const build = included(json, "builds", relationships?.build?.data?.id);
    return {
      versionString: attributes.versionString,
      state: attributes.appStoreState ?? attributes.appVersionState,
      build: build && { number: build.version, uploadedDate: build.uploadedDate },
    };
  });
}

/** The newest build: `{ number, version, uploadedDate, processingState, expired }`, or undefined when there is none. */
export function joinNewest(json) {
  const build = json.data[0];
  if (!build) return undefined;
  const { version: number, uploadedDate, processingState, expired } = build.attributes;
  const version = included(json, "preReleaseVersions", build.relationships?.preReleaseVersion?.data?.id)?.version;
  return { number, version, uploadedDate, processingState, expired };
}

/** git in `cwd`, its stdout trimmed, or undefined when it fails. */
export function gitIn(cwd) {
  return (...args) => {
    try {
      return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch {
      return undefined;
    }
  };
}

/** How `commit` stands to `target`: `{ behind, ahead }` in commits, or undefined when git doesn't know the commit. */
export function distance(git, commit, target) {
  if (git("cat-file", "-e", `${commit}^{commit}`) === undefined) return undefined;
  const behind = git("rev-list", "--count", `${commit}..${target}`);
  const ahead = git("rev-list", "--count", `${target}..${commit}`);
  return behind === undefined || ahead === undefined ? undefined : { behind: Number(behind), ahead: Number(ahead) };
}
