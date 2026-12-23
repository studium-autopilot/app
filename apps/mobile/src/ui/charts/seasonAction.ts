/**
 * The season card's headline: what the season asks of the student next (review 05.12.: the card said what was coming, never what
 * to do, and its head repeated the first row of the list under it). An exam today comes first, then a registration the student
 * still needs that ends today (a missed deadline costs the whole sitting), then an exam tomorrow; then a registration the
 * student still needs, running ("2 Prüfungen nicht angemeldet · noch 6 Tage") or the next to open before their next exam
 * ("Anmeldung ab Mo 07.12."); then their next exam; with nothing to write, the next exam period. Amber only for a registration
 * that ends within 7 days (`endsSoon`, as `warn` everywhere): one that opens in two days asks nothing yet (review 06.12.).
 */
import { daysBetween, type Exam, type ExamPeriod, type IsoDate, type Registration } from "@studium-autopilot/core";
import { count, distance, joinParts, shortDate } from "../text/format";
import { endsSoon } from "../text/labels";
import { guessWord } from "../text/unofficial";

export interface ActionPeriod {
  period: ExamPeriod;
  registration: Registration | null;
  /** The student's exams in it, still to write, that aren't registered yet. */
  unregistered: number;
}

export interface SeasonAction {
  text: string;
  /** A registration that ends within 7 days: in the deadline's amber. */
  warn: boolean;
}

/** An exam today or tomorrow outranks a registration that runs on: that day nothing else is done. */
const EXAM_FIRST_DAYS = 1;

/**
 * Exams still to register while their window is open, "4 Prüfungen nicht angemeldet · noch 4 Tage": Prüfungen's head and Heute's
 * line, which sets its two parts (`what`, `left`) on two lines. An estimated or unofficial window says so, since its last day may
 * be another.
 */
export function openRegistrationAction(
  window: Registration,
  unregistered: number,
  today: IsoDate,
): SeasonAction & { what: string; left: string } {
  const last = window.closes ?? window.until;
  const left = last === undefined ? null : daysBetween(today, last);
  const days = left === null ? null : left === 0 ? "nur noch heute" : `noch ${count(left, "Tag", "Tage")}`;
  const what = `${count(unregistered, "Prüfung", "Prüfungen")} nicht angemeldet`;
  const rest = joinParts(days, guessWord(window.event));
  return {
    text: joinParts(what, rest),
    what,
    left: rest,
    warn: last !== undefined && endsSoon(last, today),
  };
}

export function seasonAction(
  periods: readonly ActionPeriod[],
  next: Exam | null,
  examName: (exam: Exam) => string,
  today: IsoDate,
): SeasonAction | null {
  const exam = next ? { text: `${examName(next)} ${distance(next.date, today)}`, warn: false } : null;
  const examIn = next ? daysBetween(today, next.date) : null;
  if (exam && examIn === 0) return exam;
  const needed = periods.filter((p) => p.unregistered > 0 && p.registration && p.registration.phase !== "closed");
  const open = needed.find((p) => p.registration?.phase === "open");
  const last = open?.registration ? (open.registration.closes ?? open.registration.until) : undefined;
  const left = last ? daysBetween(today, last) : null;
  if (exam && examIn !== null && examIn <= EXAM_FIRST_DAYS && left !== 0) return exam;
  if (open?.registration) return openRegistrationAction(open.registration, open.unregistered, today);
  const opens = (w: Registration) => w.from ?? w.event.start;
  const coming = needed
    .flatMap((p) => (p.registration?.phase === "upcoming" ? [p.registration] : []))
    .sort((a, b) => (opens(a) < opens(b) ? -1 : 1))[0];
  if (coming && (!next || opens(coming) <= next.date)) {
    return { text: joinParts(`Anmeldung ab ${shortDate(opens(coming), today)}`, guessWord(coming.event)), warn: false };
  }
  if (exam) return exam;
  const period = periods.map((p) => p.period).find((p) => p.start > today);
  if (!period) return null;
  const name = period.sitting === "resit" ? "Nachholtermin" : "Haupttermin";
  return {
    text: joinParts(`${name} ab ${shortDate(period.start, today)}`, period.estimated && "geschätzt"),
    warn: false,
  };
}
