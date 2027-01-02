/**
 * The Windows app's reminders outside the Store package (docs/desktop.md › Reminders; in it: `windowsReminders.ts`). Windows takes no
 * notification for later from an app without a package identity, so the main process keeps the plan the page hands it (`notificationPlan.ts`, the phones' own, with the phones' texts) and shows each
 * reminder when it is due, while the app runs. The plan lies in a file, so the next start shows what came due while the app was
 * closed, marked as missed; what is older than a day is left out. Each reminder leaves the file before it shows: a crash between
 * the two loses one rather than ringing it at every start.
 */
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import * as v from "valibot";
import { daysBetween, formatClock, toBerlin, type Clock } from "@studium-autopilot/core";
import type { DesktopNotification, DesktopReminder } from "@studium-autopilot/bridge";
import { reminderListSchema } from "./wire";

/** The clock is read at least this often, so a clock that was set or a timer that stood still in standby costs a minute at most. */
export const CHECK_MS = 60_000;
/** Later than this, a reminder says that it was missed and when it was due: its "morgen" counts from then. */
export const LATE_MS = 5 * 60_000;
/** A reminder missed for longer isn't shown any more. */
export const KEPT_MS = 24 * 60 * 60_000;

export interface PlanFile {
  /** The plan as it was last saved; empty when there is none or it can't be read. */
  load(): readonly DesktopReminder[];
  save(plan: readonly DesktopReminder[]): void;
}

export function planFile(file: string): PlanFile {
  return {
    load() {
      try {
        return v.parse(reminderListSchema, JSON.parse(readFileSync(file, "utf8")));
      } catch {
        // None yet, or damaged: the page hands over a new one after its next refresh.
        return [];
      }
    },
    save(plan) {
      writeFileSync(`${file}.new`, JSON.stringify(plan), "utf8");
      renameSync(`${file}.new`, file);
    },
  };
}

export interface NotifierDeps {
  plan: PlanFile;
  clock: Clock;
  show(notification: DesktopNotification): void;
  /** The plan couldn't be saved. Never with a reminder's words. */
  onError(error: unknown): void;
}

export interface MainNotifier {
  /** Shows what is due. At the start, on waking from standby, and by its own timer. */
  check(): void;
  /** The page's new plan instead of the old one, after what was due in the old one has rung. */
  replace(plan: readonly DesktopReminder[]): void | Promise<void>;
  /** The app quits. What it still has to hand to Windows first, if anything. */
  stop(): void | Promise<void>;
}

const keyOf = ({ id, at }: DesktopReminder) => `${at} ${id}`;

export function createNotifier({ plan: file, clock, show, onError }: NotifierDeps): MainNotifier {
  let plan = file.load();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // A plan made the moment before a reminder rang still holds it, and so does one made after the PC's clock was set back.
  const rung = new Set<string>();
  // The file still holds an older plan, which the next start would ring: each check and the end save again until it worked.
  let unsaved = false;

  const keep = (next: readonly DesktopReminder[]) => {
    plan = next;
    try {
      file.save(plan);
      unsaved = false;
    } catch (error) {
      if (!unsaved) onError(error);
      unsaved = true;
    }
  };

  const check = () => {
    clearTimeout(timer);
    const now = clock.now();
    const due = plan.filter((reminder) => reminder.at <= now);
    if (due.length > 0) {
      for (const reminder of due) rung.add(keyOf(reminder));
      keep(plan.filter((reminder) => reminder.at > now));
      for (const reminder of due) if (now - reminder.at <= KEPT_MS) show(asShown(reminder, now));
    } else if (unsaved) keep(plan);
    if (plan.length === 0 && !unsaved) return;
    const next = Math.min(now + CHECK_MS, ...plan.map((reminder) => reminder.at));
    timer = setTimeout(check, next - now);
  };

  return {
    check,
    replace(next) {
      check();
      keep(next.filter((reminder) => !rung.has(keyOf(reminder))));
      check();
    },
    stop() {
      clearTimeout(timer);
      if (unsaved) keep(plan);
    },
  };
}

/** A reminder as it shows at `now`: its own words on time, and with the time it was due once it is late. */
function asShown({ at, title, body, route }: DesktopReminder, now: number): DesktopNotification {
  if (now - at <= LATE_MS) return { title, body, route };
  const day = daysBetween(toBerlin(at).date, toBerlin(now).date) === 0 ? "heute" : "gestern";
  return { title: missedTitle(at, day), body: `${title}\n${body}`, route };
}

/** What stands over a missed reminder that was due at `at`. */
export const missedTitle = (at: number, day: "heute" | "gestern"): string =>
  `Verpasste Erinnerung von ${day}, ${formatClock(toBerlin(at).minute)}`;
