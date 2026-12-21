/**
 * The ILIAS calendar feed of the demo student: exercise deadlines (in 2, 5 and 12 days, plus one past and one feedback
 * deadline), this week's sessions, course starts and a group registration window, written the way ILIAS does (its header and
 * zone, permalink URLs, "(Abgabetermin)" suffixes, a deadline at the end of a day as 00:00 of the next one). Real feeds have shown
 * no exercise yet, so the deadline shape is the plugin's (unverified).
 */
import { addDays } from "@studium-autopilot/core";
import { ILIAS_ORIGIN } from "@studium-autopilot/uni";
import { icsLocal, type DemoDay } from "../dates";
import { BERLIN_ZONE, icsCalendar, icsText, vevent } from "../ics";
import type { IliasWorld } from "./world";

const HEADER = [
  "VERSION:2.0",
  "METHOD:PUBLISH",
  "PRODID:-//ilias.de/NONSGML ILIAS Calendar V4.4//EN",
  "X-WR-TIMEZONE:Europe/Berlin",
];

function event(
  uid: string,
  date: string,
  startMinute: number,
  endMinute: number,
  summary: string,
  url: string,
  stamp: string,
): string[] {
  // ILIAS writes 24:00 as 00:00 of the next day.
  const at = (minute: number) => (minute >= 1440 ? icsLocal(addDays(date, 1), minute - 1440) : icsLocal(date, minute));
  return vevent([
    `DTSTAMP:${stamp}`,
    `UID:${uid}_pr02@${ILIAS_ORIGIN}`,
    `DTSTART;TZID=Europe/Berlin:${at(startMinute)}`,
    `DTEND;TZID=Europe/Berlin:${at(endMinute)}`,
    `SUMMARY:${icsText(summary)}`,
    `URL;VALUE=URI:${url}`,
  ]);
}

export function iliasCalendarFeed(world: IliasWorld, day: DemoDay): string {
  const stamp = `${day.today.replace(/-/g, "")}T060000Z`;
  const goto = (type: string, ref: number) => `${ILIAS_ORIGIN}/goto.php/${type}/${ref}`;
  const events: string[][] = [];
  for (const { node } of world.exercises()) {
    if (!node.due) continue;
    const date = addDays(day.today, node.due.days);
    events.push(
      event(
        `exc${node.ref}`,
        date,
        node.due.minute,
        node.due.minute,
        `${node.title} (Abgabetermin)`,
        goto("exc", node.ref),
        stamp,
      ),
    );
  }
  // A past submission and a peer-feedback deadline of S100's exercise.
  events.push(
    event(
      "exc5310131",
      addDays(day.today, -5),
      720,
      720,
      "Abgabe Übungsblatt 3 (Abgabetermin)",
      goto("exc", 5310131),
      stamp,
    ),
  );
  events.push(
    event(
      "exc5310130fb",
      addDays(day.today, 9),
      720,
      720,
      "Abgabe Übungsblatt 4 (Feedback geben bis)",
      goto("exc", 5310130),
      stamp,
    ),
  );
  for (const course of world.courses) {
    for (const block of course.blocks) {
      for (const node of block.items) {
        if (node.kind !== "session" || node.date < day.week || node.date > addDays(day.week, 6)) continue;
        events.push(
          event(
            `sess${node.ref}`,
            node.date,
            node.startMinute,
            node.endMinute,
            node.title,
            goto("sess", node.ref),
            stamp,
          ),
        );
      }
    }
  }
  events.push(
    event(
      "crs5310100",
      addDays(day.week, -35),
      615,
      705,
      "S100 Mathematische Methoden der Wirtschaftswissenschaft (Kursbeginn)",
      goto("crs", 5310100),
      stamp,
    ),
  );
  events.push(
    event(
      "grp5310162",
      addDays(day.week, -33),
      720,
      720,
      "Tutorium Gruppe 2 (Beginn der Anmeldung)",
      goto("grp", 5310162),
      stamp,
    ),
  );
  return icsCalendar(HEADER, [BERLIN_ZONE, ...events]);
}
