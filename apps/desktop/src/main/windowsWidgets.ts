/**
 * The cards for Windows' widget board (docs/desktop.md › Widgets): the page writes them ahead, `widgets.exe` beside the app hands them
 * to the board, the app closed or not. Only in the Store package, and only where Windows has a board.
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { WidgetBoard } from "@studium-autopilot/bridge";
import { runHelper } from "./helper";

/** Windows 11's first build; Windows 10 has no widget board. */
const FIRST_WITH_BOARD = 22000;

/**
 * The first board that showed this app's widgets, by its package's version. A fresh Windows brings 424, which lists them nowhere, and
 * the Store renews it within a day; the versions between weren't tried.
 */
const FIRST_SHOWING = 526;
const BOARD = /\\MicrosoftWindows\.Client\.WebExperience_(\d+)\./g;
const PACKAGES =
  "HKCU\\Software\\Classes\\Local Settings\\Software\\Microsoft\\Windows\\CurrentVersion\\AppModel\\Repository\\Packages";

/** The names of the packages this Windows account has, a line each; "" where Windows doesn't say. */
export function installedPackages(): string {
  const reg = join(process.env.SystemRoot ?? "C:\\Windows", "System32", "reg.exe");
  try {
    return execFileSync(reg, ["query", PACKAGES], { encoding: "utf8", windowsHide: true, timeout: 3000 });
  } catch {
    return "";
  }
}

/** `release`: `os.release()`, "10.0.26100". A board whose version isn't known counts as ready: nobody is sent to the Store for nothing. */
export function widgetBoard(release: string, storePackage: boolean, packages: () => string): WidgetBoard {
  if (!storePackage || !(Number(release.split(".")[2]) >= FIRST_WITH_BOARD)) return "none";
  const versions = [...packages().matchAll(BOARD)].map((match) => Number(match[1]));
  return versions.length > 0 && Math.max(...versions) < FIRST_SHOWING ? "old" : "ready";
}

/** Writes the cards whole or not at all, as `widgets.exe` can read at any moment, and has new ones handed over (`renew`). */
export const widgetsFile = (file: string, renew: () => void) => (cards: string) => {
  if (existsSync(file) && readFileSync(file, "utf8") === cards) return;
  writeFileSync(`${file}.new`, cards, "utf8");
  renameSync(`${file}.new`, file);
  renew();
};

/** Has `widgets.exe` hand the cards to the board. */
export function renewBoard(): void {
  runHelper(join(dirname(process.execPath), "widgets.exe"))("renew", "").catch((error: { code?: unknown }) =>
    console.error("Studium Autopilot: the widget board took no cards:", error.code),
  );
}
