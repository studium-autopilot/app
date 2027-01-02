/**
 * A reminder as `reminders.exe` takes it (`src/reminders/Plan.cs`): with every word it can need later, because that program has none of
 * its own. Also the way back: a click on one starts or reaches the app with the reminder's page (`launch`).
 */
import { createHash } from "node:crypto";
import { addDays, berlinToUtc, toBerlin } from "@studium-autopilot/core";
import type { DesktopReminder } from "@studium-autopilot/bridge";
import * as v from "valibot";
import { KEPT_MS, missedTitle } from "./notifier";
import { notificationSchema } from "./wire";

export interface HandedReminder {
  /** Windows' name for it, at most 64 characters: another time or other words give another tag, and with it a new notification. */
  tag: string;
  at: number;
  title: string;
  body: string;
  launch: string;
  /** Its words once it was missed, each until an instant; after the last it is never shown. */
  late: { until: number; title: string; body: string }[];
}

/** Marks a click on one of these among Electron's own ("type=click&tag=…"). */
const LAUNCH = "page:";
export const launchOfRoute = (route: string): string => `${LAUNCH}${route}`;

export function handedOver({ id, at, title, body, route }: DesktopReminder): HandedReminder {
  const midnight = berlinToUtc(addDays(toBerlin(at).date, 1), 0);
  const late = (until: number, day: "heute" | "gestern") => ({
    until,
    title: missedTitle(at, day),
    body: `${title}\n${body}`,
  });
  return {
    tag: createHash("sha256")
      .update(JSON.stringify([id, at, title, body, route]))
      .digest("hex")
      .slice(0, 32),
    at,
    title,
    body,
    launch: launchOfRoute(route),
    late: [late(midnight, "heute"), late(at + KEPT_MS, "gestern")],
  };
}

/** The page a click asks for, null for any other click. Checked like the page's own: the arguments come back from Windows. */
export function routeOfClick(args: string): string | null {
  if (!args.startsWith(LAUNCH)) return null;
  const route = v.safeParse(notificationSchema.entries.route, args.slice(LAUNCH.length));
  return route.success ? route.output : null;
}
