/**
 * `web-shot.mjs`'s command line: options with a value, flags, and the steps in the order given. Pure, so the parsing is tested
 * (`web-args.test.mjs`); web-shot.mjs turns an error into exit 2.
 */
import { CHECK_KINDS, checkOf } from "./web-expect.mjs";
import { BARE_STEP_KINDS, STEP_KINDS } from "./web-steps.mjs";

/** Options that qualify the next step: --role and --files a press, --field a --type. */
const QUALIFIERS = ["role", "field", "files"];
const PRESSES = ["tap", "tap-exact", "long-press"];

/**
 * Reads `argv` against the known `options` (with defaults) and `flags`. Resolves to `{ options, flags, steps }` with copies
 * filled in, or `{ error }` naming the first argument it couldn't read.
 */
export function parseArgs(argv, defaults) {
  const options = { ...defaults.options };
  const flags = { ...defaults.flags };
  const steps = [];
  let pending = {};
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i].replace(/^--/, "");
    const value = i + 1 < argv.length;
    if (Object.hasOwn(flags, flag)) flags[flag] = true;
    else if (BARE_STEP_KINDS.includes(flag)) {
      steps.push({ kind: flag, value: "", ...pending });
      pending = {};
    } else if (QUALIFIERS.includes(flag) && value) pending[flag] = argv[++i];
    else if (STEP_KINDS.includes(flag) && value) {
      steps.push({ kind: flag, value: argv[++i], ...pending });
      pending = {};
    } else if (Object.hasOwn(options, flag) && value) options[flag] = argv[++i];
    else return { error: `unknown or incomplete option ${argv[i]}` };
  }
  if (Object.keys(pending).length > 0) return { error: `--${Object.keys(pending)[0]} needs a step after it` };
  return { options, flags, steps };
}

/**
 * Why a step can't run as given, or null. `hasTime`: --time was given; `sizeOf`: a --resize value's size or null; `exists`: whether
 * a --files path names a file (by default every path does; the press fails then).
 */
export function stepError({ kind, value, role, field, files }, { hasTime, sizeOf, exists = () => true }) {
  if (kind === "scroll" && !Number.isFinite(Number(value))) return `--scroll takes pixels: ${value}`;
  if ((kind === "wait" || kind === "clock") && !(Number(value) >= 0)) return `--${kind} takes milliseconds: ${value}`;
  if (kind === "clock" && !hasTime) return "--clock needs --time: the app's clock is the harness's only then";
  if (kind === "shot" && !/^[a-z0-9-]+$/.test(value))
    return `--shot takes a name of letters, digits and dashes: ${value}`;
  if (kind === "link" && !value.startsWith("/")) return `--link takes the link's path, from its first /: ${value}`;
  if (kind === "resize" && !sizeOf(value)) return `--resize takes a viewport's name or WxH: ${value}`;
  if (CHECK_KINDS.includes(kind) && !checkOf(kind, value)) return `--${kind} takes a text that isn't empty: "${value}"`;
  if (role !== undefined && !PRESSES.includes(kind))
    return `--role goes before --tap, --tap-exact or --long-press, not --${kind}`;
  if (files !== undefined && !PRESSES.includes(kind))
    return `--files goes before --tap, --tap-exact or --long-press, not --${kind}`;
  const missing = files?.split(",").find((path) => path === "" || !exists(path));
  if (missing !== undefined)
    return `--files takes files separated by commas: ${missing === "" ? `"${files}" has an empty one` : `no file ${missing}`}`;
  if (field !== undefined && kind !== "type") return `--field goes before --type, not --${kind}`;
  return null;
}
