/**
 * Daily live check of the readers against the real ILIAS, IdP and Alma with a student's own login, on a server (oracle), never
 * the app. Read-only, with the app's throttles: logs in, lists the memberships, reads every course and group root and every
 * folder, session, group, content page, media pool and pool folder below them (at most 400), downloads the smallest listed file
 * once (deleted at once), reads both calendar feeds and Alma's "Belegungen", and logs out of both services. For one student
 * about 150 ILIAS requests (plus one per media pool and pool folder) and 26 Alma requests (three Alma runs, as the app makes them),
 * in two minutes; the app's own crawl reads the same pages.
 *
 * Every check that ends in a kind the app can't use (`unknown`, an unclear or interactive login, a rejected password, a page that
 * still reads as a login page, a file that comes back as a page, a feed that doesn't parse, a listed object of a type the app
 * doesn't know, a link in a page text whose scheme the app doesn't expect) becomes one line in the hint file, with the value-free
 * signature, trace, type or scheme; an empty file means all is well. Outages (429, 5xx, network) are no alert: the pipeline
 * reports those itself. Nothing written holds titles, URLs, names or file contents: titles can hold course passwords, and feed
 * URLs carry tokens.
 *
 * The login state persists in the state directory, so a rejected password is never sent again until the credentials change.
 * With a keep folder, every page and feed it reads is kept next to what the readers made of it, for the completeness scan
 * (`keep.ts`).
 *
 *   node canary.mjs <credentials file with username= and password= lines> <state dir> [hint file] [keep folder]
 *
 * Bundle first: `pnpm --filter @studium-autopilot/uni run canary:bundle` writes `packages/uni/dist/canary.mjs`.
 *
 * Agents may read ILIAS and Alma live without asking (Philip, 09.11.), within what this does: read only, the app's throttles,
 * never submit, register, consent or change anything, log out at the end, and stop after a rejected password or an unclear
 * login. The password comes only from oracle's encrypted credential, never printed; kept pages stay private.
 */
import { createHash } from "node:crypto";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { addDays, berlinToday, matchRecordedDegree, systemClock } from "@studium-autopilot/core";
import {
  INITIAL_LOGIN_STATE,
  THROTTLE,
  almaPasswordLogin,
  almaTimetable,
  attemptLogin,
  containerTarget,
  createAlma,
  createRunQueue,
  createIliasClient,
  createSession,
  createThrottle,
  iliasCalendar,
  isUniError,
  pageLinks,
  shibbolethPasswordLogin,
  userAgent,
  type ContainerItem,
  type ContainerTarget,
  type LoginAttempt,
  type LoginState,
  type LoginStateStore,
  type Session,
  type Transport,
} from "../src/index";
import { isKnownItemType } from "../src/ilias/objectType";
import { createKeep } from "./keep";
import { createNodeTransport } from "./nodeTransport";

const [credentialsPath = "", stateDir = "", hintPath, keepDir] = process.argv.slice(2);
if (!credentialsPath || !stateDir)
  throw new Error("usage: canary <credentials file> <state dir> [hint file] [keep folder]");

const MAX_CONTAINERS = 400;
const PROBE_MAX_BYTES = 10 * 1024 * 1024;
const FEED_TIMEOUT_MS = 60_000;
const OK = new Set(["ok", "calendar", "timetable"]);
/** Page-text links the app leaves as text on purpose: an address or number usually stands in the text itself. */
const TEXT_ONLY_SCHEMES = new Set(["mailto", "tel"]);
/** No alert: the server is busy or down, or an object went away between listing and reading it. */
const QUIET = new Set(["unavailable", "no-access", "not-found", "not-downloadable"]);

interface Check {
  check: string;
  kind: string;
  detail?: string;
}

const checks: Check[] = [];
const record = (check: string, result: { kind: string; detail?: string }) =>
  checks.push(
    result.detail && !OK.has(result.kind)
      ? { check, kind: result.kind, detail: result.detail }
      : { check, kind: result.kind },
  );

async function writeAtomically(path: string, text: string): Promise<void> {
  await writeFile(`${path}.tmp`, text);
  await rename(`${path}.tmp`, path);
}

function attemptResult(attempt: LoginAttempt): { kind: string; detail?: string } {
  if (attempt.kind === "refused") return { kind: `refused-${attempt.reason}` };
  const outcome = attempt.outcome;
  if (outcome.kind === "unclear") return { kind: "unclear", detail: outcome.trace };
  if (outcome.kind === "interactive") return { kind: `interactive-${outcome.reason}` };
  if (outcome.kind === "unavailable") return { kind: "unavailable" };
  return { kind: outcome.kind };
}

/** Kind and value-free detail of a reader or client result. */
function readResult(result: { kind: string; signature?: string; status?: number; attempt?: LoginAttempt }): {
  kind: string;
  detail?: string;
} {
  if (result.kind === "login-failed" && result.attempt) {
    const failed = attemptResult(result.attempt);
    return {
      kind: failed.kind === "ok" ? "login" : failed.kind,
      ...(failed.detail !== undefined ? { detail: failed.detail } : {}),
    };
  }
  const detail = result.signature ?? (result.status === undefined ? undefined : `status=${result.status}`);
  return { kind: result.kind, ...(detail !== undefined ? { detail } : {}) };
}

/** Fetches a feed anonymously, as the app does with a stored link, and names what the parser made of it. */
async function feedResult(
  feed: "ilias" | "alma",
  url: string,
  parse: (text: string) => { kind: string },
): Promise<{ kind: string; detail?: string }> {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(FEED_TIMEOUT_MS) });
    if (response.status >= 500 || response.status === 429) return { kind: "unavailable" };
    if (response.status >= 400) return { kind: "http-error", detail: `status=${response.status}` };
    const text = await response.text();
    const parsed = parse(text);
    await keep?.file("kanarie-feeds", `${feed}.ics`, text);
    keep?.result("kanarie-feeds", { feed, result: parsed });
    return parsed;
  } catch {
    return { kind: "unavailable" };
  }
}

const fields = new Map(
  (await readFile(credentialsPath, "utf8"))
    .split(/\r?\n/)
    .filter((line) => line.includes("="))
    .map((line) => [line.slice(0, line.indexOf("=")).trim(), line.slice(line.indexOf("=") + 1)] as const),
);
const username = fields.get("username")?.trim() ?? "";
const password = fields.get("password") ?? "";
const credentials = { username, readPassword: async () => password || null };

// The login state belongs to these credentials: new ones start over, as when the student enters them again in the app.
const credentialHash = createHash("sha256").update(`${username}\n${password}`).digest("hex");
const statePath = join(stateDir, "state.json");
const saved = await readFile(statePath, "utf8")
  .then((text) => JSON.parse(text) as { credentials: string; login: LoginState })
  .catch(() => null);
let loginState: LoginState = saved?.credentials === credentialHash ? saved.login : INITIAL_LOGIN_STATE;
const store: LoginStateStore = {
  load: async () => loginState,
  save: async (state) => {
    loginState = state;
    await writeAtomically(statePath, `${JSON.stringify({ credentials: credentialHash, login: state }, null, 2)}\n`);
  },
};

const clock = systemClock;
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const keep = keepDir ? createKeep(keepDir, createNodeTransport(), clock) : null;
const transport = keep?.transport ?? createNodeTransport();
const agent = userAgent("canary");
const until = addDays(berlinToday(clock), 200);
const started = Date.now();
// Logins run as a tap, not as the background: a pause or a pending consent is tried again the next day, but a rejected
// password stays locked.
const iliasLogin = shibbolethPasswordLogin(credentials);
const logInToIlias = (session: Session) => attemptLogin({ login: iliasLogin, session, store, clock, trigger: "user" });

async function checkIlias(): Promise<void> {
  const ilias = createSession({
    service: "ilias",
    transport,
    throttle: createThrottle(THROTTLE.ilias, { clock, sleep }),
    userAgent: agent,
  });
  const first = await logInToIlias(ilias);
  record("ilias login", attemptResult(first));
  if (first.kind !== "done" || first.outcome.kind !== "ok") return;
  const client = createIliasClient({
    session: ilias,
    today: () => berlinToday(clock),
    logIn: (session) => logInToIlias(session),
  });

  keep?.label("memberships");
  const memberships = await client.memberships();
  record("ilias memberships", readResult(memberships));
  if (memberships.kind === "ok") keep?.result("kanarie-ilias", { memberships: memberships.value });
  // The whole tree, roots first, as the app's crawl reads it; groups one isn't a member of show only their join page.
  const queue: ContainerTarget[] =
    memberships.kind === "ok"
      ? [...memberships.value.courses, ...memberships.value.groups].map(({ refId, type, url }) => ({
          refId,
          type: type as string,
          url,
        }))
      : [];
  const seen = new Set(queue.map((target) => target.refId));
  const files: ContainerItem[] = [];
  for (let listed = 0; listed < MAX_CONTAINERS; listed++) {
    const target = queue.shift();
    if (!target) break;
    keep?.label(`${target.type}:${target.refId}${target.folderId ? `:${target.folderId}` : ""}`);
    const listing = await client.container(target);
    record(`ilias container ${target.type}`, readResult(listing));
    keep?.result("kanarie-ilias", {
      ...target,
      read: listing.kind,
      ...(listing.kind === "ok" ? listing.value : readResult(listing)),
    });
    if (listing.kind !== "ok") continue;
    for (const link of pageLinks(listing.value.page)) {
      // The app shows such a link's text without a link; a new scheme there (a meeting app, a calendar) is worth a look.
      const scheme = link.target.kind === "other" ? link.target.scheme : null;
      if (scheme !== null && !TEXT_ONLY_SCHEMES.has(scheme))
        record("ilias page link", { kind: "unknown-link", detail: scheme || "none" });
    }
    for (const item of listing.value.items) {
      // The app shows it as a generic item and counts it; here it alerts once per type, so someone looks at the new kind.
      if (!isKnownItemType(item.type)) record("ilias item type", { kind: "unknown-type", detail: item.type || "none" });
      if (item.kind === "file" && item.size !== null) files.push(item);
      const below =
        (item.kind === "folder" || item.kind === "session") &&
        item.parentSessionRefId === null &&
        item.member !== false;
      // A pool folder has no ref id of its own: its target is the pool's ref and the folder's id (`containerTarget`).
      const id = item.type === "mepfold" ? item.id : item.refId;
      const next = id === null ? null : containerTarget({ id, type: item.type });
      if (!below || !id || !next || item.url === null || seen.has(id)) continue;
      seen.add(id);
      queue.push({ ...next, url: item.url });
    }
  }

  // Listings that show files but never their size would mean the property markup changed.
  const probe = files.sort((a, b) => (a.size ?? 0) - (b.size ?? 0))[0];
  if (!probe) record("ilias download", { kind: seen.size ? "no-file-with-size" : "no-courses" });
  else {
    const destination = join(stateDir, "probe.part");
    const outcome = await client.download(probe, { destination, maxBytes: PROBE_MAX_BYTES });
    await rm(destination, { force: true });
    record("ilias download", readResult(outcome));
  }

  const calendarUrl = await client.calendarFeedUrl();
  record("ilias calendar link", readResult(calendarUrl));
  if (calendarUrl.kind === "ok") {
    record(
      "ilias calendar feed",
      await feedResult("ilias", calendarUrl.value, (text) => iliasCalendar(text, { until })),
    );
  }
  keep?.label("logout");
  await client.logOut();
}

async function checkAlma(): Promise<void> {
  const almaLogin = almaPasswordLogin(credentials);
  const throttle = createThrottle(THROTTLE.alma, { clock, sleep });
  const runs = createRunQueue();
  const almaOver = (over: Transport) =>
    createAlma({
      session: createSession({ service: "alma", transport: over, throttle, userAgent: agent }),
      logIn: (session) => attemptLogin({ login: almaLogin, session, store, clock, trigger: "user" }),
      runs,
    });
  const alma = almaOver(transport);
  keep?.label("alma timetable");
  const timetableUrl = await alma.timetableFeedUrl();
  record("alma timetable link", readResult(timetableUrl));
  keep?.result("kanarie-alma", { read: timetableUrl.kind });
  if (timetableUrl.kind === "ok") {
    record(
      "alma timetable feed",
      await feedResult("alma", timetableUrl.value, (text) => almaTimetable(text, { until })),
    );
  }
  // A page with a table outside Alma's units alerts (`unknown`); a unit the reader doesn't model (a course, a new kind) alerts as
  // `unknown-unit`, with how many: the app shows it only as an item to open in Alma.
  keep?.label("alma enrollments");
  const enrollments = await alma.enrollments();
  record("alma enrollments", readResult(enrollments));
  if (enrollments.kind === "ok" && enrollments.value.kind === "entries" && enrollments.value.others.length) {
    record("alma enrollments unit", { kind: "unknown-unit", detail: `count=${enrollments.value.others.length}` });
  }
  keep?.result("kanarie-alma", {
    enrollments: enrollments.kind === "ok" ? enrollments.value : readResult(enrollments),
  });

  // This page carries birth data and the matriculation number, so it never goes through the keep folder's transport, and only
  // whether the app still reads it is recorded: the account's degree must match a catalog.
  const degrees = await almaOver(createNodeTransport()).degrees();
  record("alma degrees", readResult(degrees));
  if (degrees.kind === "ok" && !degrees.value.some((degree) => matchRecordedDegree(degree).prefill)) {
    record("alma degree match", { kind: "unknown", detail: `degrees=${degrees.value.length}` });
  }
}

for (const [name, check] of [
  ["ilias", checkIlias],
  ["alma", checkAlma],
] as const) {
  try {
    await check();
  } catch (error) {
    // Only the kind: a foreign error message may quote a URL with its token.
    const kind = isUniError(error) ? error.kind : "crash";
    const detail = error instanceof Error ? error.name : undefined;
    record(name, {
      kind: kind === "network" || kind === "timeout" ? "unavailable" : kind,
      ...(detail !== undefined ? { detail } : {}),
    });
  }
}

await keep?.finish();
const alerts = checks.filter((check) => !OK.has(check.kind) && !QUIET.has(check.kind));
const counted = new Map<string, number>();
for (const check of alerts) {
  const line = `- ${check.check}: ${check.kind}${check.detail ? ` (${check.detail})` : ""}`;
  counted.set(line, (counted.get(line) ?? 0) + 1);
}
const lines = [...counted].map(([line, count]) => (count > 1 ? `${line} ×${count}` : line));
await writeAtomically(
  join(stateDir, "last-run.json"),
  `${JSON.stringify({ at: new Date().toISOString(), seconds: Math.round((Date.now() - started) / 1000), checks }, null, 2)}\n`,
);
if (hintPath) await writeAtomically(hintPath, lines.length ? `${lines.join("\n")}\n` : "");
const unreached = checks.filter((check) => check.kind === "unavailable").length;
console.log(
  lines.length
    ? lines.join("\n")
    : `canary: ${checks.length} checks, no alert${unreached ? `, ${unreached} not reached (outage)` : ""}`,
);
