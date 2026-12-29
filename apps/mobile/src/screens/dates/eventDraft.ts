/** Neuer Termin's fields (`NewEventSheet.tsx`): what the form shows of an own event, and the input it saves of what it shows. */
import type { IsoDate, StudyEvent } from "@studium-autopilot/core";
import { onlyEdited } from "../../runtime/formEdit";
import type { OwnEventInput } from "../../state/store";

export const NO_MODULE = "–";
/** First suggestion when the student switches the time on. */
export const DEFAULT_START = 10 * 60;
/** How long an event is until the student says otherwise, in minutes. */
const DEFAULT_LENGTH = 90;
/** 23:59: an own event ends on its day. */
const DAY_END = 24 * 60 - 1;

/**
 * When an event from `start` ends at first: an hour and a half later, at the latest at the end of its day (23:00 gave 24:30).
 * One from 23:59 has no end: there is none after it, and an end at its start can't be saved.
 */
export const defaultEnd = (start: number): number | null =>
  start < DAY_END ? Math.min(start + DEFAULT_LENGTH, DAY_END) : null;

/** A stored end as the form shows it: an earlier version saved 24:30 for an event from 23:00. */
const endOf = (end: number, from: number | null): number | null =>
  end <= DAY_END ? end : from === null || from < DAY_END ? DAY_END : null;

export interface EventDraft {
  title: string;
  category: OwnEventInput["category"];
  moduleCode: string;
  date: IsoDate;
  from: number | null;
  to: number | null;
  place: string;
  note: string;
}

export function draftOf(event: StudyEvent | undefined, note: string | undefined, today: IsoDate): EventDraft {
  const from = event?.startMinute ?? null;
  return {
    title: event?.title ?? "",
    category: !event || event.category === "deadline" ? "deadline" : event.category === "exam" ? "exam" : "event",
    moduleCode: event?.moduleCode ?? NO_MODULE,
    date: event?.start ?? today,
    from,
    to: event?.endMinute !== undefined ? endOf(event.endMinute, from) : from !== null ? defaultEnd(from) : null,
    place: event?.place ?? "",
    note: note ?? "",
  };
}

/** A new one on `day`: the most usual, a deadline; from a free stretch of the day (`from`) an event that begins there. */
export function newDraft(day: IsoDate, from: number | undefined): EventDraft {
  const draft = draftOf(undefined, undefined, day);
  return from === undefined ? draft : { ...draft, category: "event", from, to: defaultEnd(from) };
}

/** A deadline has one time, anything else from and to. */
export const isRanged = ({ from, category }: Pick<EventDraft, "from" | "category">): boolean =>
  from !== null && category !== "deadline";

export function inputOf(draft: EventDraft): OwnEventInput {
  const { title, category, moduleCode, date, from, to, place, note } = draft;
  return {
    title: title.trim(),
    category,
    start: date,
    ...(moduleCode !== NO_MODULE ? { moduleCode } : {}),
    ...(from !== null ? { startMinute: from } : {}),
    ...(isRanged(draft) && to !== null ? { endMinute: to } : {}),
    ...(place.trim() ? { place: place.trim() } : {}),
    note: note.trim(),
  };
}

/** The fields that are one choice: a day with its times. */
const WHEN: readonly (keyof EventDraft)[] = ["date", "from", "to"];

/**
 * What "Termin bearbeiten" saves: what the student changed since the form `opened`, and the rest as it is `now`, which another
 * device may have changed. Compared as the form shows it, so another category alone is no edit of the times, although a deadline
 * saves no end. The times follow the category they end up with (`isRanged`): only something with a from has a to.
 */
export function editedInput(typed: EventDraft, opened: EventDraft, now: EventDraft): OwnEventInput {
  // An end the form doesn't show is none the student chose.
  const plain = (draft: EventDraft, to = draft.to): EventDraft => ({
    ...draft,
    title: draft.title.trim(),
    place: draft.place.trim(),
    note: draft.note.trim(),
    to,
  });
  const edited = onlyEdited(plain(typed, isRanged(typed) ? typed.to : opened.to), plain(opened), plain(now), [WHEN]);
  return inputOf({ ...edited, to: edited.to ?? (edited.from !== null ? defaultEnd(edited.from) : null) });
}
