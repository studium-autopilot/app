/**
 * What the Windows app takes from its command line (docs/desktop.md › Launch arguments). A build from source, which the smoke test
 * and the web harness drive, and the install check's own build take `--sa-profile=<folder>` (everything in that folder) and
 * `--sa-query=<query>` (the page's query, `?saDemo=1&saRoute=/unterlagen`, as the web harness passes it), and leave the rest to
 * Electron and Chromium. A shipped app takes nothing: no switch of its own, and none of Chromium's, which open the student's page
 * to a debugger (`--remote-debugging-port`), an extension, a proxy or a forged certificate. It takes only what Windows passes, a
 * file path, COM's `-Embedding`, one link to a page of the app, the app's own `page:` or nothing, and refuses to start on anything
 * else, before it opens a window, a port or a profile.
 */
import { linkedPage } from "@studium-autopilot/bridge";
import { routeOfClick } from "./handover";

/**
 * Which build the main process is, set at build time (`scripts/build.mjs`): from source (`npm run build`, the smoke test, the
 * dev start), the release that goes into the installer (`npm run dist`), or the install check's copy of that release, which
 * differs from it in this one value only.
 */
export type BuildKind = "source" | "release" | "check";

export type Launch =
  | {
      kind: "accepted";
      /** The throwaway profile's folder, or null for the real app data and Documents folder. */
      profileFolder: string | null;
      /** The page's query, `?…`, or "" for none. */
      query: string;
      /** The link that started it, one `linkedPage` takes, or null. */
      link: string | null;
      /** The page a clicked notification asks for, when the app starts itself again for it; null for none. */
      route: string | null;
    }
  | { kind: "refused"; argument: string };

/** The exit code of a refused start. */
export const REFUSED_EXIT = 64;

const PROFILE = "--sa-profile=";
const QUERY = "--sa-query=";

/**
 * Chromium's and Node's switches that open the page or the main process to someone else, asked of Chromium's own reading of the
 * command line as well: the allowlist below already refuses each, this holds should Chromium ever split the line differently
 * from `process.argv`. Node's `--inspect*` are off by the fuses too (`scripts/installer.mjs`).
 */
export const CHROMIUM_DOORS = [
  "remote-debugging-port",
  "remote-debugging-pipe",
  "remote-debugging-address",
  "remote-allow-origins",
  "inspect",
  "inspect-brk",
  "inspect-port",
  "js-flags",
  "user-data-dir",
  "load-extension",
  "proxy-server",
  "proxy-pac-url",
  "host-rules",
  "host-resolver-rules",
  "ignore-certificate-errors",
  "ignore-certificate-errors-spki-list",
  "disable-web-security",
  "no-sandbox",
  "single-argument",
] as const;

/** How to read the command line. */
export interface LaunchContext {
  /** Where the arguments start in `process.argv`: after the exe, and after the app's folder when Electron runs it from source. */
  firstArg: number;
  build: BuildKind;
  /** `app.isPackaged`: the exe isn't Electron's own (installed, unpacked by electron-builder, or from the Store). */
  packaged: boolean;
  /** `app.commandLine.hasSwitch`: Chromium's reading of the command line. */
  hasSwitch(name: string): boolean;
}

/**
 * Whether this build takes launch switches: a build from source run by Electron's own exe, and the install check's build. Never
 * the release, also when its exe is renamed to Electron's, and never a packaged build that isn't the check's.
 */
export const takesSwitches = (build: BuildKind, packaged: boolean): boolean =>
  build === "check" || (build === "source" && !packaged);

/**
 * An argument Windows passes to an app: a file path (a file dropped on it, "Öffnen mit"), which the app ignores. Never a switch:
 * Chromium reads `--x`, `-x` and, on Windows, `/x` as switches, and stops at `--`.
 */
const isFilePath = (arg: string): boolean => /^(?:[A-Za-z]:\\|\\\\[^\\])/.test(arg);

/**
 * How Windows starts the app for a click on a notification while it is closed (COM's own argument). It names no page: a reminder's
 * comes through COM afterwards (`handover.ts`), and for any other notification the app opens as from the Start menu.
 */
const isNotificationClick = (arg: string): boolean => arg === "-Embedding";

/** The app's own word when it starts itself again for a click that came while it was closing (`main.ts`): one of its pages, checked. */
const routeIn = (args: readonly string[]): string | null =>
  args.map(routeOfClick).find((route) => route !== null) ?? null;

/**
 * The launch `argv` (`process.argv`) asks for. A link stands alone: text a website put into it that Windows split into more
 * arguments is no link any more.
 */
export function launchOf(argv: readonly string[], context: LaunchContext): Launch {
  const args = argv.slice(context.firstArg);
  const link = args.slice(-1).find((arg) => linkedPage(arg) !== null) ?? null;
  const route = routeIn(args);
  if (!takesSwitches(context.build, context.packaged)) {
    const taken = (arg: string) =>
      isFilePath(arg) || isNotificationClick(arg) || routeOfClick(arg) !== null || (arg === link && args.length === 1);
    const stray = args.find((arg) => !taken(arg)) ?? CHROMIUM_DOORS.find((name) => context.hasSwitch(name));
    return stray === undefined
      ? { kind: "accepted", profileFolder: null, query: "", link, route }
      : { kind: "refused", argument: stray };
  }
  const value = (prefix: string) => args.find((arg) => arg.startsWith(prefix))?.slice(prefix.length) ?? "";
  const query = value(QUERY);
  return {
    kind: "accepted",
    profileFolder: value(PROFILE) || null,
    query: query.startsWith("?") ? query : "",
    link,
    route,
  };
}
