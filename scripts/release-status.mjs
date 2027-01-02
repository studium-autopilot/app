#!/usr/bin/env node
/**
 * What every channel runs, against one commit (`release.sh status`, docs/release.md › Status):
 *
 *   node scripts/release-status.mjs <records dir> [<commit>]     (default origin/main; run from the repo)
 *
 * Shows a single-version alignment summary across all production channels (App Store, Windows Store, Android APK) plus Philip's
 * TestFlight staging build and audience guard, followed by one row per channel and OTA runtime manifest. Sources, each the live
 * one where there is one: App Store Connect for the App Store, TestFlight and TestFlight beta groups, the ledger for the Windows
 * Store and public APK (including unsubmitted/unpublished builds), and the live update manifests of every recorded runtime and
 * the target's. Publishes nothing; a source that can't be read is a row saying why, never a missing one.
 */
import { fileURLToPath } from "node:url";
import { audienceProblem, audienceSummary, compareVersions } from "./testflight-check.mjs";
import { latest, readLedger } from "./release-ledger.mjs";
import { PLATFORMS } from "./update-agents.mjs";
import { configFacts, distance, fetchAsc, fetchManifest, gitIn, readRecords } from "./release-sources.mjs";

/** States in which an App Store version is on sale. */
const ON_SALE = new Set(["READY_FOR_SALE", "READY_FOR_DISTRIBUTION"]);

/** A row for the runtime's live update (`answer` as `fetchManifest` gives it). */
export function otaRow(platform, runtime, answer, frozen = false) {
  const channel = `${PLATFORMS[platform].name} OTA, runtime ${runtime}`;
  const prefix = frozen ? "frozen, " : "";
  if (answer.error) return { channel, note: `${prefix}${answer.error}` };
  if (answer.none) return { channel, note: frozen ? "frozen, none published" : "none published" };
  const { manifest } = answer;
  const release = manifest.extra?.release;
  return {
    channel,
    version: release?.version ?? manifest.extra?.expoClient?.version,
    commit: release?.commit,
    date: manifest.createdAt,
    note: `${prefix}update ${manifest.id.slice(0, 8)}${release?.commit ? "" : ", unknown commit (made before updates named it)"}`,
  };
}

/** The commit and runtime of iOS build `number`, uploaded at `uploadedDate`: from the ledger, else the one record built within an hour after. */
export function iosBuildOrigin(number, uploadedDate, records, ledger) {
  const line = latest(ledger, "ios-binary", (entry) => String(entry.build) === String(number));
  if (line) return { commit: line.commit, runtime: line.runtime };
  const uploaded = Date.parse(uploadedDate);
  const matches = records.flatMap(({ name, record }) => {
    const build = record.builds?.ios ?? (record.commit ? { commit: record.commit, built: record.built } : undefined);
    const after = build ? Date.parse(build.built) - uploaded : NaN;
    const runtime = /^runtime-([0-9]+)\.json$/.exec(name)?.[1];
    return runtime && after >= 0 && after <= 60 * 60_000 ? [{ commit: build.commit, runtime }] : [];
  });
  return matches.length === 1 ? matches[0] : undefined;
}

/** The App Store's and TestFlight's rows from `asc` (`fetchAsc`). */
export function ascRows(asc, records, ledger) {
  if (asc.error) return [{ channel: "App Store and TestFlight", note: `App Store Connect: ${asc.error}` }];
  const binary = (channel, build, version, extra) => {
    const origin = build && iosBuildOrigin(build.number, build.uploadedDate, records, ledger);
    const notes = [
      build ? `build ${build.number}` : "no build",
      origin ? `runtime ${origin.runtime}` : "unknown commit",
      ...extra,
    ];
    return { channel, version, commit: origin?.commit, date: build?.uploadedDate, note: notes.join(", ") };
  };
  const live = asc.versions
    .filter((v) => ON_SALE.has(v.state))
    .sort((a, b) => compareVersions(a.versionString, b.versionString))
    .at(-1);
  const coming = asc.versions
    .filter((v) => !ON_SALE.has(v.state) && (!live || compareVersions(v.versionString, live.versionString) > 0))
    .map((v) => `${v.versionString} ${v.state}`);
  const rows = [
    live
      ? binary("App Store", live.build, live.versionString, coming)
      : { channel: "App Store", note: ["none on sale", ...coming].join(", ") },
  ];
  const newest = asc.newest;
  const audience = asc.groups ? audienceProblem(asc.groups) : null;
  const audienceNote = !asc.groups ? [] : audience ? [`WARNING: ${audience}`] : [audienceSummary(asc.groups)];
  const state = newest
    ? [
        newest.processingState === "VALID" ? [] : [newest.processingState],
        newest.expired ? ["expired"] : [],
        audienceNote,
      ].flat()
    : audienceNote;
  rows.push(
    newest
      ? binary("TestFlight (Philip)", newest, newest.version, state)
      : { channel: "TestFlight (Philip)", note: ["no build", ...state].join(", ") },
  );
  return rows;
}

/**
 * The rows the ledger alone knows: the Windows Store's newest submission and Android's newest publish (Google Play once any
 * `google-play` entry is recorded, otherwise legacy direct APK), each noting any newer staged/built artifact.
 */
export function ledgerRows(ledger) {
  const submitted = latest(ledger, "windows-store", (entry) => entry.step === "submitted");
  const waitingStore = latest(
    ledger,
    "windows-store",
    (entry) => entry.step === "package" && (!submitted || ledger.indexOf(entry) > ledger.indexOf(submitted)),
  );
  const laterStore = waitingStore
    ? [`package ${waitingStore.version} (${waitingStore.commit.slice(0, 9)}) built, not marked submitted`]
    : [];
  const winRow = submitted
    ? {
        channel: "Windows Store",
        version: submitted.version,
        commit: submitted.commit,
        date: submitted.at,
        note: ["submitted in Partner Center", ...laterStore].join(", "),
      }
    : { channel: "Windows Store", note: ["no submission in the ledger", ...laterStore].join(", ") };

  const hasPlay = ledger.some((entry) => entry.channel === "google-play");
  if (hasPlay) {
    const prod = latest(ledger, "google-play", (entry) => entry.track === "production");
    const prodCode = Number(prod?.versionCode ?? 0);
    const stagedTracks = ["closed", "internal"]
      .map((track) => latest(ledger, "google-play", (entry) => entry.track === track))
      .filter((entry) => entry && Number(entry.versionCode) > prodCode);
    const highestPlay = Math.max(prodCode, ...stagedTracks.map((entry) => Number(entry.versionCode)));
    const waiting = latest(ledger, "android-binary", (entry) => Number(entry.versionCode) > highestPlay);
    const notes = [
      ...(prod ? [`production, versionCode ${prod.versionCode}`] : ["no production release yet"]),
      ...stagedTracks.map((entry) => `${entry.track} track ${entry.version} (versionCode ${entry.versionCode})`),
      ...(waiting
        ? [
            `AAB ${waiting.version} (versionCode ${waiting.versionCode}, ${waiting.commit.slice(0, 9)}) built, not uploaded`,
          ]
        : []),
    ];
    return [
      winRow,
      prod
        ? { channel: "Google Play", version: prod.version, commit: prod.commit, date: prod.at, note: notes.join(", ") }
        : { channel: "Google Play", note: notes.join(", ") },
    ];
  }

  const apk = latest(ledger, "apk");
  const waitingApk = latest(
    ledger,
    "android-binary",
    (entry) => !apk || Number(entry.versionCode) > Number(apk.versionCode),
  );
  const laterApk = waitingApk
    ? [
        `AAB/APK ${waitingApk.version} (versionCode ${waitingApk.versionCode}, ${waitingApk.commit.slice(0, 9)}) built, not marked published`,
      ]
    : [];
  return [
    winRow,
    apk
      ? {
          channel: "Android APK",
          version: apk.version,
          commit: apk.commit,
          date: apk.at,
          note: [`versionCode ${apk.versionCode}, ${apk.url}`, ...laterApk].join(", "),
        }
      : { channel: "Android APK", note: ["nothing in the ledger", ...laterApk].join(", ") },
  ];
}

/** One-line single-version alignment summary across the three production channels plus Philip's TestFlight staging build. */
export function alignmentSummary(asc, ledger) {
  const appStore = asc.error
    ? "unknown"
    : (asc.versions
        .filter((v) => ON_SALE.has(v.state))
        .sort((a, b) => compareVersions(a.versionString, b.versionString))
        .at(-1)?.versionString ?? "none");
  const windows = latest(ledger, "windows-store", (entry) => entry.step === "submitted")?.version ?? "none";
  const hasPlay = ledger.some((entry) => entry.channel === "google-play");
  const androidLabel = hasPlay ? "Google Play" : "Android APK";
  const android = hasPlay
    ? (latest(ledger, "google-play", (entry) => entry.track === "production")?.version ?? "none")
    : (latest(ledger, "apk")?.version ?? "none");
  const testflight = asc.error ? undefined : asc.newest?.version;
  const staged = testflight && testflight !== appStore ? ` (TestFlight staging ${testflight})` : "";
  const audience = asc.groups ? audienceProblem(asc.groups) : null;
  const warn = audience ? `\nwarning: ${audience}` : "";
  if (appStore !== "none" && appStore !== "unknown" && appStore === windows && appStore === android) {
    return `alignment: aligned on ${appStore} (App Store, Windows Store, ${androidLabel})${staged}${warn}`;
  }
  return `alignment: diverged — App Store ${appStore}, Windows Store ${windows}, ${androidLabel} ${android}${staged}${warn}`;
}

/** "2026-12-07 13:18" in Berlin, or "" for none. */
export function berlin(iso) {
  if (!iso) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const part = (type) => parts.find((p) => p.type === type).value;
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}`;
}

/** The table: `rows` with each commit's distance to the target (`distanceOf(commit)` as `distance` gives it). */
export function render(rows, distanceOf) {
  const cells = rows.map((row) => {
    const d = row.commit ? distanceOf(row.commit) : undefined;
    const behind = !row.commit ? "" : d ? `${d.behind}${d.ahead ? ` +${d.ahead}` : ""}` : "not in repo";
    return [
      row.channel,
      row.version ?? "",
      row.commit ? row.commit.slice(0, 9) : "",
      berlin(row.date),
      behind,
      row.note ?? "",
    ];
  });
  const table = [["channel", "version", "commit", "date (Berlin)", "behind", "note"], ...cells];
  const widths = table[0].map((_, i) => Math.max(...table.map((cell) => cell[i].length)));
  return table
    .map((cell) =>
      cell
        .map((text, i) => (i === cell.length - 1 ? text : text.padEnd(widths[i])))
        .join("  ")
        .trimEnd(),
    )
    .join("\n");
}

/** Everything `release.sh status` prints, from sources passed in (the tests' fakes, or the live ones). */
export async function status({ recordsDir, target, git, fetchManifest: manifestOf, fetchAsc: ascOf }) {
  const head = git("rev-parse", "--verify", `${target}^{commit}`);
  if (!head) throw new Error(`git doesn't know ${target}`);
  const source = git("show", `${head}:apps/mobile/app.config.ts`);
  const facts = source ? configFacts(source) : {};
  const records = readRecords(recordsDir);
  const ledger = readLedger(recordsDir);
  const frozenOf = (platform, runtime) =>
    Boolean(records.find(({ name }) => name === `runtime-${runtime}.json`)?.record.frozen?.[platform]);
  const runtimes = (pattern, current) =>
    [
      ...new Set([
        ...records.map(({ name }) => pattern.exec(name)?.[1]).filter(Boolean),
        ...(current ? [current] : []),
      ]),
    ].sort((a, b) => Number(b.replace("a", "")) - Number(a.replace("a", "")));
  const ios = runtimes(/^runtime-([0-9]+)\.json$/, facts.ios);
  const android = runtimes(/^runtime-(a[0-9]+)\.json$/, facts.android);
  // The version Windows students have; an older one's fixes ended with it.
  const store = latest(ledger, "windows-store", (entry) => entry.step === "submitted");
  const windows = store ? [`w${store.version}`] : [];
  const [asc, updates] = await Promise.all([
    ascOf(),
    Promise.all([
      ...ios.map(async (runtime) => otaRow("ios", runtime, await manifestOf("ios", runtime), frozenOf("ios", runtime))),
      ...android.map(async (runtime) =>
        otaRow("android", runtime, await manifestOf("android", runtime), frozenOf("android", runtime)),
      ),
      ...windows.map(async (runtime) => otaRow("windows", runtime, await manifestOf("windows", runtime))),
    ]),
  ]);
  const rows = [...ascRows(asc, records, ledger), ...ledgerRows(ledger), ...updates];
  const title =
    `against ${target} = ${head.slice(0, 9)}: version ${facts.version ?? "?"}, iOS runtime ${facts.ios ?? "?"}, ` +
    `Android runtime ${facts.android ?? "?"}`;
  return `${title}\n${alignmentSummary(asc, ledger)}\n\n${render(rows, (commit) => distance(git, commit, head))}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [recordsDir, target = "origin/main"] = process.argv.slice(2);
  if (!recordsDir) {
    console.error("usage: node scripts/release-status.mjs <records dir> [<commit>]");
    process.exit(2);
  }
  console.log(await status({ recordsDir, target, git: gitIn(process.cwd()), fetchManifest, fetchAsc }));
}
