#!/usr/bin/env node
// The first step of .github/workflows/sim-shots.yml: checks its routes and `more` inputs before any billed minute is spent, so a
// mistake in them fails in seconds instead of after pnpm install and the build (8 to 34 minutes).
//
//   ROUTES=<input> MORE=<input> node scripts/sim-shots-args.mjs <file>
//
// <file> gets `--routes <routes>` and then more's arguments, each ended by a NUL byte; the Shots step passes them to
// scripts/mac-sim-run.sh after the workflow's own options. `more` is split at spaces, tabs and line breaks; single or double
// quotes keep spaces in a value and are dropped. There are no escapes (a backslash is refused), and no shell ever reads it.
// It may hold only the options of mac-sim-run.sh that no input of the workflow sets, each with its value:
//   --first-name Alexandra --set 'colourSet="obsidian"' --tap 'Seiten|Studium' --scroll
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** The options `more` may hold and the value each takes (null: none). The test reads them off mac-sim-run.sh's own parser. */
export const MORE_OPTIONS = new Map([
  ["--first-name", "text"],
  ["--set", "setting"],
  ["--tap", "step"],
  ["--type", "step"],
  ["--turn", "turn"],
  ["--wait", "seconds"],
  ["--connector", "state"],
  ["--scroll", null],
  ["--drag", null],
  ["--fresh", null],
]);

/** mac-sim-run.sh's options that the workflow sets itself: from its inputs, or fixed (--out, --name, --app; --clean has no runner). */
export const WORKFLOW_OPTIONS = [
  "--routes",
  "--devices",
  "--appearance",
  "--text-size",
  "--landscape",
  "--demo",
  "--out",
  "--name",
  "--app",
  "--clean",
];

/** The states `--connector` may name; the test holds this list to `WEB_CONNECTOR_STARTS` in `apps/mobile/src/native/webConnector.ts`. */
export const CONNECTOR_STATES = [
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

// Tabs and line breaks would split the plan mac-sim-run.sh writes as tab-separated lines.
const CONTROL = { test: (text) => [...text].some((ch) => ch < " " || ch === "\u007f") };
const SEPARATOR = /[ \t\r\n]/;
const GESTURE = /^(?:tap=.+|type=.+|scroll|drag)$/;
// upload-artifact (v7.0.2's validateFilePath) refuses a file whose path holds one of these, or CR or LF (CONTROL), and then
// uploads nothing: a route's name ends its shot's file name.
const NOT_IN_FILE_NAMES = /["*:<>?|]/;
// The quotes a RUN line of the verification map puts round --routes; no shell strips them from a form's field.
const QUOTED = /^["']|["']$/;
const padded = (piece) => piece !== piece.trim();
// plan.tsv's mark for an empty field: the shoot unit would skip the tap or the typing without saying so.
const EMPTY_MARK = "-";

const VALUE_PROBLEM = {
  text: (value) => (value === "" ? "is empty" : null),
  step: (value) =>
    value === "" ? "is empty" : value === EMPTY_MARK ? "is -, which the shoot unit reads as none" : null,
  turn: (value) => (value === "portrait" || value === "landscape" ? null : "is portrait or landscape"),
  seconds: (value) => (/^[0-9]+$/.test(value) ? null : "is a whole number of seconds"),
  state: (value) =>
    CONNECTOR_STATES.includes(value) ? null : "is a state of the connector's stand-in, as in text-off",
  setting: (value) => {
    const key = /^([A-Za-z][\w.-]*)=(.*)$/s.exec(value);
    if (!key) return 'is <device_value key>=<JSON>, as in colourSet="obsidian"';
    try {
      JSON.parse(key[2]);
      return null;
    } catch {
      return `holds no JSON after ${key[1]}= (a text is quoted: ${key[1]}="obsidian")`;
    }
  },
};

/** `text` split into arguments as the header describes, or why it can't be. */
export function split(text) {
  if (text.includes("\\"))
    return { error: "more takes no backslashes: put a value that holds double quotes in single quotes" };
  const args = [];
  let current = null;
  let quote = null;
  for (const ch of text) {
    if (quote) {
      if (ch === quote) quote = null;
      else current += ch;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
      current ??= "";
    } else if (SEPARATOR.test(ch)) {
      if (current !== null) args.push(current);
      current = null;
    } else current = (current ?? "") + ch;
  }
  if (quote) return { error: `more has an unmatched ${quote}` };
  if (current !== null) args.push(current);
  return { args };
}

/** The `more` input as mac-sim-run.sh's arguments, or the first reason it can't be passed on. */
export function checkMore(text) {
  const split_ = split(text);
  if (split_.error) return split_;
  const { args } = split_;
  for (let i = 0; i < args.length; i++) {
    const option = args[i];
    if (CONTROL.test(option)) return { error: `more: ${JSON.stringify(option)} holds a control character` };
    if (WORKFLOW_OPTIONS.includes(option))
      return { error: `more: ${option} is set by this workflow, not through more` };
    if (!MORE_OPTIONS.has(option)) {
      return {
        error: `more: ${JSON.stringify(option)} is not an option it takes; it takes ${[...MORE_OPTIONS.keys()].join(" ")}`,
      };
    }
    const kind = MORE_OPTIONS.get(option);
    if (kind === null) continue;
    const value = args[++i];
    // A value that reads as an option is one the user forgot: mac-sim-run.sh would take the option as the value.
    if (value === undefined || value.startsWith("--")) return { error: `more: ${option} needs a value` };
    const problem = CONTROL.test(value) ? "holds a control character" : VALUE_PROBLEM[kind](value);
    if (problem) return { error: `more: ${option} ${JSON.stringify(value)}: the value ${problem}` };
  }
  return { args };
}

/** The routes mac-sim-run.sh shoots, or the first entry its parser would misread. */
export function checkRoutes(text) {
  const routes = text;
  if (routes === "") return { error: "routes: none given" };
  if (CONTROL.test(routes)) return { error: "routes: they hold a control character" };
  for (const entry of routes.split(",")) {
    const at = `routes: ${JSON.stringify(entry)}`;
    if (QUOTED.test(entry))
      return { error: `${at}: routes take no shell quotes; paste heute=/,/termine, not "heute=/,/termine"` };
    const named = !entry.startsWith("/") && entry.includes("=");
    const name = named ? entry.slice(0, entry.indexOf("=")) : "";
    const [path, ...gestures] = (named ? entry.slice(name.length + 1) : entry).split("::");
    // A / or \ in the file name would be a folder on the PC (Git Bash, a download to Windows).
    if (named && (name === "" || /[/\\]/.test(name)))
      return { error: `${at}: a name before = is not empty and has no / or \\` };
    if (NOT_IN_FILE_NAMES.test(name))
      return { error: `${at}: the name ends the shot's file name, which can't hold " : < > | * ?` };
    // Blanks after a comma, before one or at the end: the app would open "/termine " and the driver look for "Seiten ".
    const pieces = [
      name,
      path,
      ...gestures.flatMap((g) => (g.startsWith("tap=") ? g.slice(4).split("|") : [g.replace(/^type=/, "")])),
    ];
    if (pieces.some(padded)) return { error: `${at}: no spaces around commas, =, :: or |` };
    if (!path.startsWith("/")) return { error: `${at}: each route is [<name>=]/<path>, as in heute=/ or /termine` };
    const unknown = gestures.find((g) => !GESTURE.test(g));
    if (unknown !== undefined)
      return { error: `${at}: ::${unknown} is not ::tap=<labels>, ::type=<text>, ::scroll or ::drag` };
    const none = gestures.find((g) => g === `tap=${EMPTY_MARK}` || g === `type=${EMPTY_MARK}`);
    if (none !== undefined) return { error: `${at}: ::${none} is -, which the shoot unit reads as none` };
  }
  return { routes };
}

function main(file) {
  const routes = checkRoutes(process.env.ROUTES ?? "");
  const more = checkMore(process.env.MORE ?? "");
  const problems = [routes.error, more.error, file ? null : "usage: node scripts/sim-shots-args.mjs <file>"].filter(
    Boolean,
  );
  // JSON.stringify keeps an input's text on this line, after the fixed ::error:: (no workflow command starts mid-line).
  for (const problem of problems) console.log(`::error::${problem}`);
  if (problems.length > 0) process.exit(2);
  const args = ["--routes", routes.routes, ...more.args];
  writeFileSync(file, args.map((arg) => `${arg}\0`).join(""));
  console.log(`mac-sim-run.sh gets after the workflow's own options: ${JSON.stringify(args)}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv[2]);
