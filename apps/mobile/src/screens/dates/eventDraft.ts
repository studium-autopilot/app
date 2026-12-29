/** Neuer Termin's fields (`NewEventSheet.tsx`): what the form shows of an own event, and the input it saves of what it shows. */
import type { IsoDate, StudyEvent } from "@studium-autopilot/core";
import { onlyEdited } from "../../runtime/formEdit";
import type { OwnEventInput } from "../../state/store";

export const NO_MODULE = "–";
/** First suggestion when the student switches the time on. */
export const DEFAULT_START = 10 * 60;
export const DEFAULT_LENGTH = 90;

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
    to: event?.endMinute ?? (from !== null ? from + DEFAULT_LENGTH : null),
    place: event?.place ?? "",
    note: note ?? "",
  };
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
  return inputOf({ ...edited, to: edited.to ?? (edited.from !== null ? edited.from + DEFAULT_LENGTH : null) });
}
