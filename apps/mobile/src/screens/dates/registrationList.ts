/**
 * Anmeldungen's list: the groups in order and what a row says about its window. By phase first, so nothing open sits below
 * something closed; in each phase the programme's windows, then the voluntary ones; in a group, a window the student is in
 * already (ticked off, or merged with their ILIAS group's) comes last, as it asks nothing of them.
 */
import { addDays, type IsoDate, type Registration } from "@studium-autopilot/core";
import { distance, joinParts, shortDate, time } from "../../ui/format";
import { endsSoon, type Tone } from "../../ui/labels";
import { eventTitle, isOptional } from "../model/events";
import { guessState } from "../../ui/unofficial";

export interface RegistrationGroup {
  phase: Registration["phase"];
  optional: boolean;
  items: readonly Registration[];
}

const PHASES: readonly Registration["phase"][] = ["open", "upcoming", "closed"];

const registered = (r: Registration) => r.registered;

export function registrationGroups(list: readonly Registration[]): RegistrationGroup[] {
  const groups: RegistrationGroup[] = [];
  for (const phase of PHASES)
    for (const optional of [false, true]) {
      const items = list.filter((r) => r.phase === phase && isOptional(r.event) === optional);
      // A stable sort keeps the opening order within "to do" and within "done".
      const ordered = [...items].sort((a, b) => Number(registered(a)) - Number(registered(b)));
      if (ordered.length) groups.push({ phase, optional, items: ordered });
    }
  return groups;
}

/** Windows closed longer than this don't set the axis: the semester's closed ones would push today to the right. */
const AXIS_CLOSED_DAYS = 7;

/**
 * The windows that set the time axis: one the student is in (open until April) stretched it and squeezed the others, and so
 * would the windows that closed weeks ago.
 */
export function axisWindows(list: readonly Registration[], today: IsoDate): Registration[] {
  const recent = list.filter((r) => r.phase !== "closed" || (r.closes ?? r.from ?? today) >= addDays(today, -AXIS_CLOSED_DAYS));
  const open = recent.filter((r) => !registered(r));
  return open.length ? open : recent.length ? recent : [...list];
}

/**
 * When a window runs, in words as Obsidian's "Wann" column said it, both ends where they are known (review o1, 12.11.: the start
 * stood only in the bar): "läuft seit Di 27.10. · bis Mo 30.11. · in 18 Tagen", "ab Mo 07.12. · in 25 Tagen · bis Mo 18.01.",
 * "Di 13.10., 16:00 – So 25.10., 23:59 · vor 18 Tagen". The end is the day it closes (`closes`): a talk's window that names only
 * its opening "läuft seit Mo 01.03. · bis Fr 12.03.", as Heute says it, not "läuft seit Mo 01.03." and later "vorbei". An open
 * window without either end says nothing the "offen" group doesn't.
 */
export function windowWhen(r: Registration, today: IsoDate): string | null {
  const at = (day: IsoDate, minute: number | undefined) => `${shortDate(day, today)}${minute !== undefined ? `, ${time(minute)}` : ""}`;
  const until = r.closes ? at(r.closes, r.untilMinute) : null;
  const from = r.from ? at(r.from, r.fromMinute) : null;
  if (r.phase === "open") {
    const since = from ? `läuft seit ${from}` : "läuft";
    return until ? joinParts(since, `bis ${until}`, distance(r.closes ?? today, today)) : from ? since : null;
  }
  if (r.phase === "upcoming") return r.from ? joinParts(`ab ${from}`, distance(r.from, today), until && `bis ${until}`) : "demnächst";
  if (!until) return "vorbei";
  return joinParts(from ? `${from} – ${until}` : `bis ${until}`, distance(r.closes ?? today, today));
}

/** An open window the student isn't in yet that closes within a week: Anmeldungen says so in amber, as a state. */
export function closesSoon(r: Registration, today: IsoDate): boolean {
  return r.phase === "open" && !r.registered && r.closes !== undefined && endsSoon(r.closes, today);
}

/**
 * A row's states: "Prüfung" in a group that mixes exam and course registrations, the student's group of the module (a choice,
 * so the accent), "angemeldet" (done, so green), "geschätzt" (amber, as on every row: the window's days are a guess, as
 * Obsidian's table marked them). Never a word the title says ("Tutorium Gruppe 2", "Prüfungsanmeldung").
 */
export function windowStates(r: Registration, options: { mixed: boolean; group: string | undefined }): { label: string; tone: Tone }[] {
  const title = eventTitle(r.event).toLowerCase();
  const says = (word: string) => title.includes(word.toLowerCase());
  const states: { label: string; tone: Tone }[] = [];
  if (options.mixed && r.event.registration?.kind === "exam" && !says("Prüfung")) states.push({ label: "Prüfung", tone: "neutral" });
  if (options.group && !says(options.group)) states.push({ label: options.group, tone: "accent" });
  if (registered(r)) states.push({ label: "angemeldet", tone: "good" });
  const guess = guessState(r.event);
  if (guess) states.push(guess);
  return states;
}

/** Exam and course registrations side by side in one group: only then does "Prüfung" tell rows apart. */
export function mixesKinds(items: readonly Registration[]): boolean {
  return items.some((r) => r.event.registration?.kind === "exam") && items.some((r) => r.event.registration?.kind !== "exam");
}
