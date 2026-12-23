/** What a registration window's row on Termine says: when it runs, its states and where to register. */
import { daysBetween, type IsoDate, type Registration } from "@studium-autopilot/core";
import { eventTitle, isOptional } from "../model/events";
import { count, distance, endsSoon, guessState, joinParts, shortDate, time, type Tone } from "../../ui/text";

const at = (day: IsoDate, minute: number | undefined, today: IsoDate) =>
  `${shortDate(day, today)}${minute !== undefined ? `, ${time(minute)}` : ""}`;

/**
 * When a window runs, with both ends where they are known: "läuft seit Di 27.10. · bis Mo 30.11. · in 18 Tagen", "ab Mo 07.12. ·
 * in 25 Tagen · bis Mo 18.01.", "Di 13.10., 16:00 – So 25.10., 23:59 · vor 18 Tagen". The end is the day it closes (`closes`): a
 * talk's window that names only its opening closes with the talk. VoiceOver's words for every row, and a closed one's line.
 */
export function windowWhen(r: Registration, today: IsoDate): string {
  const until = r.closes ? at(r.closes, r.untilMinute, today) : null;
  const from = r.from ? at(r.from, r.fromMinute, today) : null;
  if (r.phase === "open") {
    const since = from ? `läuft seit ${from}` : "läuft";
    return joinParts(since, until && `bis ${until}`, r.closes && distance(r.closes, today));
  }
  if (r.phase === "upcoming")
    return r.from ? joinParts(`ab ${from}`, distance(r.from, today), until && `bis ${until}`) : "demnächst";
  if (!until) return "vorbei";
  return joinParts(from ? `${from} – ${until}` : `bis ${until}`, distance(r.closes ?? today, today));
}

/**
 * A row's line beside a date block or under a head that shows `shown`, which it leaves out: how long an open window still runs
 * leads ("noch 14 Tage · bis 23:59 · seit Mo 09.11."), a coming one says when it opens ("öffnet in 56 Tagen · ab 09:00 · bis Fr
 * 22.01., 23:59"). `lead` stands apart: it turns amber in the window's last week.
 */
export function windowLine(
  r: Registration,
  today: IsoDate,
  shown: IsoDate | null,
): { lead: string | null; rest: string } {
  const point = (word: string, day: IsoDate | undefined, minute: number | undefined) =>
    day === undefined
      ? null
      : day === shown
        ? minute !== undefined && `${word} ${time(minute)}`
        : `${word} ${at(day, minute, today)}`;
  const until = point("bis", r.closes, r.untilMinute);
  if (r.phase === "closed") return { lead: null, rest: windowWhen(r, today) };
  if (r.phase === "upcoming")
    return {
      lead: r.from ? `öffnet ${distance(r.from, today)}` : "demnächst",
      rest: joinParts(point("ab", r.from, r.fromMinute), until),
    };
  const since = point("seit", r.from, r.fromMinute);
  if (r.closes === undefined)
    return { lead: null, rest: joinParts(since ? `läuft ${since}` : "läuft", "ohne Enddatum") };
  const left = daysBetween(today, r.closes);
  return { lead: left === 0 ? "endet heute" : `noch ${count(left, "Tag", "Tage")}`, rest: joinParts(until, since) };
}

/** An open window the student isn't in yet that closes within a week: its row says so in amber. */
export function closesSoon(r: Registration, today: IsoDate): boolean {
  return r.phase === "open" && !r.registered && r.closes !== undefined && endsSoon(r.closes, today);
}

/**
 * A row's states: "Prüfung" for an exam registration, the student's group of the module (`group`: a choice, so the accent),
 * "angemeldet" (done, so green), "geschätzt" or "inoffiziell", "freiwillig". Never a word the title says ("Tutorium Gruppe 2",
 * "Prüfungsanmeldung").
 */
export function windowStates(r: Registration, group: string | null): { label: string; tone: Tone }[] {
  const title = eventTitle(r.event).toLowerCase();
  const says = (word: string) => title.includes(word.toLowerCase());
  const states: { label: string; tone: Tone }[] = [];
  if (r.event.registration?.kind === "exam" && !says("Prüfung")) states.push({ label: "Prüfung", tone: "neutral" });
  if (group && !says(group)) states.push({ label: group, tone: "accent" });
  if (r.registered) states.push({ label: "angemeldet", tone: "good" });
  const guess = guessState(r.event);
  if (guess) states.push({ label: guess.label, tone: guess.tone });
  if (isOptional(r.event)) states.push({ label: "freiwillig", tone: "neutral" });
  return states;
}
