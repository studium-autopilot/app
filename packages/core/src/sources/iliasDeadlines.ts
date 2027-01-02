/**
 * ILIAS calendar deadlines (submissions and peer feedback of exercises) → `StudyEvent`s. The key of a deadline must survive every
 * refresh, because the student's ticks and notes hang on it: it is the exercise, the kind, a hash of the (password-free) title and
 * the deadline's own date. ILIAS drops deadlines older than 30 days from its feed; a key built from a running number shifted
 * then, and ticks moved to other weeks. A date never shifts.
 */
import type { StudyEvent } from "../events/types";
import { shortHash } from "../hash";
import { moduleCodeInText, type ModuleCode } from "../moduleCode";
import { titleModuleCode } from "../study/catalog/lookup";
import type { ProgrammeCatalog } from "../study/rules/types";
import { titleKey } from "../text";
import { formatClock } from "../time/berlin";
import type { IsoDate } from "../time/isoDate";
import { withoutPassword } from "./password";
import { compareText } from "./order";

/** `other`: an exercise date whose kind suffix the reader doesn't know; its title is kept as written. */
export type IliasDeadlineKind = "submission" | "feedback" | "other";

/** One deadline as read from the ILIAS calendar feed (`packages/uni`, `ics/iliasCalendar.ts`). */
export interface IliasDeadline {
  /** Ref id of the ILIAS exercise. */
  ref: string;
  kind: IliasDeadlineKind;
  /** The assignment's title without the kind suffix; may still hold a course password. */
  title: string;
  date: IsoDate;
  /** Berlin minutes after midnight; 1440 is the end of the day (ILIAS's "00:00" of the next day). */
  minute: number;
  /** Permalink of the exercise. */
  url: string;
  /** ILIAS's description of the object, in full and without a course password. */
  description?: string;
  /** Cancelled in ILIAS: kept, so a stored deadline shows as cancelled instead of vanishing. */
  cancelled: boolean;
}

export interface IliasDeadlineOptions {
  /** The module of an exercise, from the student's ILIAS courses; falls back to a code in the title. */
  moduleCodeOf?: (ref: string) => ModuleCode | null;
  /**
   * The student's catalog, where the caller has it: a title's code is the first one the catalog has (`titleModuleCode`), also a
   * generic or printed one (OC1, M13); without it, the first distinctive code.
   */
  catalog?: ProgrammeCatalog;
}

export function iliasDeadlineEvents(
  deadlines: readonly IliasDeadline[],
  options: IliasDeadlineOptions = {},
): StudyEvent[] {
  const unique = new Map<string, { deadline: IliasDeadline; title: string; base: string }>();
  for (const deadline of deadlines) {
    const title = withoutPassword(deadline.title);
    const base = `exc/${deadline.ref}/${deadline.kind}/${shortHash(titleKey(title))}`;
    const exact = `${base}/${deadline.date}/${deadline.minute}`;
    if (!unique.has(exact)) unique.set(exact, { deadline, title, base });
  }
  // Two deadlines of the same assignment on one day are told apart by their time, both of them.
  const perDay = new Map<string, number>();
  for (const { deadline, base } of unique.values()) {
    const day = `${base}/${deadline.date}`;
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }

  return [...unique.values()]
    .map(({ deadline, title, base }) => {
      const day = `${base}/${deadline.date}`;
      const key = (perDay.get(day) ?? 0) > 1 ? `${day}T${formatClock(deadline.minute).replace(":", "")}` : day;
      const moduleCode =
        options.moduleCodeOf?.(deadline.ref) ??
        (options.catalog ? titleModuleCode(options.catalog, title) : moduleCodeInText(title));
      const event: StudyEvent = {
        id: `ilias:${key}`,
        source: "ilias",
        title,
        category: "deadline",
        start: deadline.date,
        startMinute: deadline.minute,
        ...(moduleCode ? { moduleCode } : {}),
        optional: false,
        estimated: false,
        resit: false,
        interimTest: false,
        ...(deadline.description ? { info: deadline.description } : {}),
        sourceUrl: deadline.url,
        cancelled: deadline.cancelled,
      };
      return event;
    })
    .sort(
      (a, b) => compareText(a.start, b.start) || (a.startMinute ?? 0) - (b.startMinute ?? 0) || compareText(a.id, b.id),
    );
}

/**
 * An ILIAS peer-feedback deadline. It carries its assignment's title, as the submission does, so whoever names it must tell the two
 * apart; the kind is part of the key `iliasDeadlineEvents` builds.
 */
export function isPeerFeedback(event: Pick<StudyEvent, "id" | "source">): boolean {
  return event.source === "ilias" && event.id.includes(`/${"feedback" satisfies IliasDeadlineKind}/`);
}

const NUMBER_PATTERNS = [
  /(?:übungs|uebungs|aufgaben)?(?:blatt|zettel)\s*(?:nr\.?\s*|no\.?\s*|#\s*)?(\d{1,2})(?!\d)/i,
  /(?:hausaufgabe|aufgabe|übung|uebung|assignment|sheet|exercise|homework|abgabe)\s*(?:nr\.?\s*|no\.?\s*|#\s*)?(\d{1,2})(?!\d)/i,
  /(?:^|\s)(\d{1,2})\.\s*(?:übungs|uebungs)?(?:blatt|zettel|übung|uebung|aufgabe|hausaufgabe|abgabe)/i,
];

/**
 * The sheet number in an assignment title ("Übungsblatt 3", "3. Übungsblatt", "Problem Sheet #5"), 1–30, else null. Lets the
 * app say "Abgabe 3" where the title itself must not appear (the lock screen).
 */
export function submissionNumber(title: string): number | null {
  for (const pattern of NUMBER_PATTERNS) {
    const match = pattern.exec(title);
    if (!match) continue;
    const number = Number(match[1]);
    return number >= 1 && number <= 30 ? number : null;
  }
  return null;
}
