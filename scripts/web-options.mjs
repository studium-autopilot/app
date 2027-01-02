/**
 * The page options of the web harness (what the app is opened with: route, day, time, viewports, text size, the stand-ins'
 * starts), read from the parsed command line (`web-args.mjs`) and checked. Shared by `web-shot.mjs` and the journey suite
 * (`web-journeys.mjs`, `journeys.mjs`), so a journey's arguments mean what they mean on the command line. Tests:
 * `web-options.test.mjs`.
 */
import { spawnSync } from "node:child_process";
import { VIEWPORTS } from "./web-page.mjs";

/** The options with a value and their defaults, as `parseArgs` takes them. */
export const PAGE_OPTIONS = {
  route: "/",
  date: null,
  time: null,
  viewport: "iphone,ipad",
  notifications: "denied",
  network: null,
  connector: null,
  sync: null,
  relay: null,
  mirror: null,
  central: null,
  mensa: null,
  mail: null,
  runtime: null,
  "text-scale": null,
  demo: "normal",
};
/**
 * The page's flags; `desktop`: the Windows app's words and controls (`saDesktop=1`, `desktopPlatform.web.ts`), `moving-ground`: the
 * first start's road moves however slowly this machine draws it, and lies there as pictures without the flag (`__saGround`,
 * `start/stage/stage.ts`).
 */
export const PAGE_FLAGS = {
  dark: false,
  "no-demo": false,
  desktop: false,
  "assistant-reminder": false,
  "moving-ground": false,
};

const NETWORKS = ["open", "outside", "offline", "slow"];
const CONNECTOR_STARTS = [
  "connected",
  "ended",
  "unsupported",
  "offline",
  "end-fails",
  "seal-fails",
  "deck",
  "deck-new",
  "deck-broken",
  "plan",
  "plan-new",
  "plan-broken",
  "plan-missing",
  "plan-decks",
  "plan-decks-new",
  "plan-cards",
  "plan-new-deck",
  "plan-list",
  "plan-list-late",
  "text-off",
  "cards-off",
  "link-off",
  "link-refused",
  "link-expired",
  "link-used",
  "link-full",
  "link-today",
  "link-open-today",
  "apple",
  "key-fails",
  "work-fails",
];
const SYNC_STARTS = ["empty", "restore", "off", "full"];
/** Our sync relay's stand-in (`webRelay.ts`). */
const RELAY_STARTS = [
  "empty",
  "pad",
  "offline",
  "writes-paused",
  "paused",
  "full",
  "lone-full",
  "removed",
  "expired",
  "no-key",
  "new-devices",
  "gate-off",
  "proof-refused",
  "challenge-expired",
  "challenge-used",
  "open-full",
  "work",
  "attest",
  "unsupported",
];
const MIRROR_STARTS = ["up", "offline", "full", "login", "other-device", "slow"];
/** The scenarios on top of the demo; `bundled` alone is for a page without the demo. */
const CENTRAL_STARTS = ["paused", "stale", "bundled"];
const MENSA_STARTS = ["down", "broken", "partial", "break"];
const MAIL_STARTS = [
  "slow",
  "no-copy",
  "fails",
  "wrong-recipient",
  "too-large",
  "empty",
  "one",
  "many",
  "edge",
  "offline",
  "lost",
  "gone",
  "no-trash",
];
const DEMO_CHOICES = [
  "normal",
  "worst",
  "worst-long",
  "worst-two",
  "worst-hyphen",
  "worst-arabic",
  "worst-hebrew",
  "edge",
  "large",
  "new",
  "done",
];

/** cygpath's POSIX path for a Windows one, or null where there is no cygpath. */
const cygpath = (path) => {
  const back = spawnSync("cygpath", ["-u", path], { encoding: "utf8" });
  return back.status === 0 ? back.stdout.trim() : null;
};

/**
 * Git Bash rewrites an argument like `/termine` to `C:/Program Files/Git/termine`; cygpath (`toPosix`) turns it back. Anything
 * not starting with a drive stays as it is.
 */
export const unmangle = (path, toPosix = cygpath) => (/^[A-Za-z]:[\\/]/.test(path) ? (toPosix(path) ?? path) : path);

/** The steps whose value is a path in the app, which Git Bash rewrites as it does --route's. */
const PATH_STEPS = ["link"];

/** The steps with their app paths turned back (`unmangle`): a --link P is P again, however the shell passed it. */
export const unmangleSteps = (steps, toPosix = cygpath) =>
  steps.map((step) => (PATH_STEPS.includes(step.kind) ? { ...step, value: unmangle(step.value, toPosix) } : step));

/** Whether a string is a real day YYYY-MM-DD. */
export const isDay = (day) => {
  const midnight = Date.parse(`${day}T00:00:00Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(midnight) && new Date(midnight).toISOString().startsWith(day)
  );
};

const oneOf = (flag, value, allowed) =>
  value !== null && !allowed.includes(value)
    ? `--${flag} is ${allowed.slice(0, -1).join(", ")} or ${allowed.at(-1)}: ${value}`
    : null;

/**
 * The page options as settings for `web-page.mjs#openPage`: `{ route, date, clock ([hours, minutes] or null), viewports,
 * textScale, notifications, network, connector, sync, relay, mirror, central, mensa, mail, demo, dark, noDemo, desktop, reminder, ground, runtime }`, or `{ error }` naming the first option that
 * is malformed (web-shot turns it into exit 2).
 */
export function pageSettings(options, flags) {
  const route = unmangle(options.route);
  if (!route.startsWith("/")) return { error: `--route must start with /: ${route}` };
  const viewports = options.viewport.split(",");
  for (const name of viewports)
    if (!VIEWPORTS[name]) return { error: `unknown viewport ${name} (${Object.keys(VIEWPORTS).join(", ")})` };
  const textScale = options["text-scale"] === null ? null : Number(options["text-scale"]);
  if (textScale !== null && !(textScale >= 0.8 && textScale <= 3.2))
    return { error: `--text-scale takes a factor from 0.8 to 3.2: ${options["text-scale"]}` };
  if (options.date !== null && !isDay(options.date)) return { error: `--date takes a day YYYY-MM-DD: ${options.date}` };
  const clock = options.time === null ? null : /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(options.time);
  if (options.time !== null && !clock) return { error: `--time takes a time HH:MM: ${options.time}` };
  if (options.runtime !== null && !/^[1-9]\d*$/.test(options.runtime))
    return { error: `--runtime takes an iOS runtime number: ${options.runtime}` };
  const error =
    oneOf("notifications", options.notifications, ["granted", "denied", "silent"]) ??
    oneOf("network", options.network, NETWORKS) ??
    oneOf("connector", options.connector, CONNECTOR_STARTS) ??
    oneOf("sync", options.sync, SYNC_STARTS) ??
    oneOf("relay", options.relay, RELAY_STARTS) ??
    oneOf("mirror", options.mirror, MIRROR_STARTS) ??
    oneOf("central", options.central, CENTRAL_STARTS) ??
    oneOf("mensa", options.mensa, MENSA_STARTS) ??
    oneOf("mail", options.mail, MAIL_STARTS);
  if (error) return { error };
  const noDemo = flags["no-demo"];
  if (options.central === "bundled" && !noDemo)
    return { error: "--central bundled is for the first start: add --no-demo" };
  const onDemo = [
    options.central !== null && options.central !== "bundled" && "--central",
    options.mensa !== null && "--mensa",
    options.mail !== null && "--mail",
  ];
  const needsDemo = onDemo.find(Boolean);
  if (noDemo && needsDemo)
    return { error: `${needsDemo} ${options[needsDemo.slice(2)]} works on the demo: drop --no-demo` };
  if (!DEMO_CHOICES.includes(options.demo))
    return { error: `--demo is one of ${DEMO_CHOICES.join(", ")}: ${options.demo}` };
  return {
    route,
    date: options.date,
    clock: clock ? [clock[1], clock[2]] : null,
    viewports,
    textScale,
    notifications: options.notifications,
    network: options.network,
    connector: options.connector,
    sync: options.sync,
    relay: options.relay,
    mirror: options.mirror,
    central: options.central,
    mensa: options.mensa,
    mail: options.mail,
    demo: options.demo,
    dark: flags.dark,
    noDemo,
    desktop: flags.desktop,
    reminder: flags["assistant-reminder"],
    ground: flags["moving-ground"],
    runtime: options.runtime,
  };
}
