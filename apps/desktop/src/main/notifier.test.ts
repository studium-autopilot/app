import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { berlinToUtc } from "@studium-autopilot/core";
import type { DesktopNotification, DesktopReminder } from "@studium-autopilot/bridge";
import { createNotifier, planFile, type MainNotifier } from "./notifier";

const at = (date: string, hour: number, minute = 0) => berlinToUtc(date, hour * 60 + minute);
const SIX = at("2026-11-16", 18);
const reminder = (id: string, when: number): DesktopReminder => ({
  id,
  at: when,
  title: "Frist morgen",
  body: `Abgabe in ${id} morgen, 12:00`,
  route: `/termine/${id}`,
});
const MISSED = "Verpasste Erinnerung von heute, 18:00";

let folder: string;
let shown: DesktopNotification[];
let running: MainNotifier[];
const errors = vi.fn();

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "sa-notifier-"));
  shown = [];
  running = [];
  errors.mockReset();
  vi.useFakeTimers();
});
afterEach(() => {
  for (const notifier of running) notifier.stop();
  vi.useRealTimers();
  rmSync(folder, { recursive: true, force: true });
});

const file = () => join(folder, "reminders.json");
/** The app starts at `now`, as `main.ts` starts it. */
function start(now: number): MainNotifier {
  vi.setSystemTime(now);
  const notifier = createNotifier({
    plan: planFile(file()),
    clock: { now: () => Date.now() },
    show: (notification) => void shown.push(notification),
    onError: errors,
  });
  running.push(notifier);
  notifier.check();
  return notifier;
}
const quit = (notifier: MainNotifier) => notifier.stop();
const titles = () => shown.map((notification) => notification.title);

it("shows a reminder on time with the phones' words, and once", () => {
  const notifier = start(at("2026-11-16", 17));
  const plan = [reminder("B110", SIX)];
  notifier.replace(plan);
  vi.advanceTimersByTime(SIX - Date.now() - 1);
  expect(shown).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(shown).toEqual([{ title: "Frist morgen", body: "Abgabe in B110 morgen, 12:00", route: "/termine/B110" }]);
  // A plan made the moment before it rang arrives after it.
  notifier.replace(plan);
  vi.advanceTimersByTime(3_600_000);
  quit(notifier);
  start(at("2026-11-16", 20));
  expect(shown).toHaveLength(1);
});

it("shows what came due while the app was closed at the next start, marked as missed, and never again", () => {
  const closed = start(at("2026-11-16", 17));
  closed.replace([reminder("B110", SIX), reminder("B180", at("2026-11-17", 18))]);
  quit(closed);
  quit(start(at("2026-11-16", 19)));
  expect(shown).toEqual([
    { title: MISSED, body: "Frist morgen\nAbgabe in B110 morgen, 12:00", route: "/termine/B110" },
  ]);
  quit(start(at("2026-11-16", 19, 1)));
  expect(shown).toHaveLength(1);
  start(at("2026-11-18", 9));
  expect(titles()).toEqual([MISSED, "Verpasste Erinnerung von gestern, 18:00"]);
});

it("leaves out what was missed for more than a day", () => {
  const closed = start(at("2026-11-16", 17));
  closed.replace([reminder("B110", SIX)]);
  quit(closed);
  quit(start(SIX + 24 * 3_600_000 + 1));
  expect(shown).toEqual([]);
  expect(readFileSync(file(), "utf8")).toBe("[]");
});

it("stays silent once the switch is off, and for a date that was deleted or moved", () => {
  const notifier = start(at("2026-11-16", 17));
  notifier.replace([reminder("B110", SIX), reminder("B180", SIX)]);
  notifier.replace([reminder("B180", at("2026-11-16", 20))]);
  vi.advanceTimersByTime(at("2026-11-16", 19) - Date.now());
  expect(shown).toEqual([]);
  vi.advanceTimersByTime(3_600_000);
  expect(shown.map((notification) => notification.route)).toEqual(["/termine/B180"]);
  notifier.replace([reminder("S100", at("2026-11-16", 21))]);
  notifier.replace([]);
  quit(notifier);
  start(at("2026-11-16", 22));
  expect(shown).toHaveLength(1);
});

it("rings after standby before the page's new plan drops it", () => {
  const notifier = start(at("2026-11-16", 17));
  notifier.replace([reminder("B110", SIX)]);
  // The PC slept: its clock went on, the timers didn't.
  vi.setSystemTime(at("2026-11-16", 19));
  notifier.replace([]);
  expect(titles()).toEqual([MISSED]);
  notifier.check();
  expect(shown).toHaveLength(1);
});

it("finds a due reminder within a minute when the clock jumped and nothing said so", () => {
  const notifier = start(at("2026-11-16", 17));
  notifier.replace([reminder("B110", SIX)]);
  vi.setSystemTime(SIX + 1);
  vi.advanceTimersByTime(60_000);
  expect(titles()).toEqual(["Frist morgen"]);
});

it("rings once each around midnight and in the hours the clocks change", () => {
  const nights = [
    [at("2026-12-31", 23, 59), at("2027-01-01", 0), at("2027-01-01", 0, 1)],
    [at("2027-03-28", 1, 59), at("2027-03-28", 3)],
    // 02:30 comes twice that night.
    [at("2026-10-25", 1, 59), at("2026-10-25", 2, 30), at("2026-10-25", 2, 30) + 3_600_000],
  ];
  for (const night of nights) {
    shown = [];
    const notifier = start((night[0] ?? 0) - 1_800_000);
    const plan = night.map((when, i) => reminder(`n${i}`, when));
    notifier.replace(plan);
    for (let hour = 0; hour < 6; hour++) {
      vi.advanceTimersByTime(1_800_000);
      notifier.replace(plan.filter((one) => one.at > Date.now()));
    }
    quit(notifier);
    expect(shown.map((notification) => notification.route)).toEqual(plan.map((one) => one.route));
    expect(new Set(titles())).toEqual(new Set(["Frist morgen"]));
  }
});

it("saves a plan again that couldn't be saved, so the next start rings nothing the student switched off", () => {
  const notifier = start(at("2026-11-16", 17));
  notifier.replace([reminder("B110", SIX)]);
  mkdirSync(`${file()}.new`);
  notifier.replace([]);
  vi.advanceTimersByTime(180_000);
  expect(errors).toHaveBeenCalledOnce();
  rmSync(`${file()}.new`, { recursive: true });
  vi.advanceTimersByTime(60_000);
  expect(vi.getTimerCount()).toBe(0);
  quit(notifier);
  start(at("2026-11-16", 19));
  expect(shown).toEqual([]);
});

it("saves it as the app closes, when that comes before the next check", () => {
  const notifier = start(at("2026-11-16", 17));
  notifier.replace([reminder("B110", SIX)]);
  mkdirSync(`${file()}.new`);
  notifier.replace([]);
  rmSync(`${file()}.new`, { recursive: true });
  quit(notifier);
  start(at("2026-11-16", 19));
  expect(shown).toEqual([]);
});

it("rings on when the plan can't be saved, and starts from a damaged file as from none", () => {
  writeFileSync(file(), '[{"id":');
  const notifier = createNotifier({
    plan: { load: planFile(file()).load, save: () => expect.fail("disk full") },
    clock: { now: () => Date.now() },
    show: (notification) => void shown.push(notification),
    onError: errors,
  });
  running.push(notifier);
  vi.setSystemTime(at("2026-11-16", 17));
  notifier.replace([reminder("B110", SIX)]);
  vi.advanceTimersByTime(3_600_000);
  expect(titles()).toEqual(["Frist morgen"]);
  expect(errors).toHaveBeenCalled();
});
