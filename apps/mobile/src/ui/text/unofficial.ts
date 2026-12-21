/**
 * The cohort's unofficial word (central `inoffiziell`, Philip 17.11.: "Mit Vermerk veröffentlichen, immer neutral"): a date or a
 * session's change that no official source confirms is shown as the chat says it, marked with ⓘ; a tap on the mark tells what it
 * means and what the official word is (`UnofficialMark`). Never who said it (the data doesn't know). Pure, so the widgets write
 * the same words.
 */
import type { Session, StudyEvent, UnofficialHint } from "@studium-autopilot/core";
import { joinParts, time, timeRange } from "./format";
import type { Tone } from "./labels";

export const UNOFFICIAL_TITLE = "Inoffiziell";
export const UNOFFICIAL_TEXT = "Achtung, inoffiziell: Diese Info ist nicht offiziell bestätigt.";

/**
 * Where a box sets its lines, the ⓘ symbol after an unofficial value stands as this: a no-break space keeps it with the last word,
 * and its width is about the symbol's. The box draws the symbol in its place (`withoutMark`).
 */
export const UNOFFICIAL_MARK = `${String.fromCharCode(0xa0)}ⓘ`;

/** A line of a box without the mark, and whether it had one. */
export function withoutMark(line: string): { text: string; marked: boolean } {
  return line.endsWith(UNOFFICIAL_MARK)
    ? { text: line.slice(0, -UNOFFICIAL_MARK.length), marked: true }
    : { text: line, marked: false };
}

/**
 * "inoffiziell" as the state of a date the chat gave as a whole: a pill leads with ⓘ (its row opens the date, where the mark is
 * tapped), a phone's meta line writes the word in the information colour. A session's hint is no state of the session: it goes
 * with the value it changes (`unofficialLabel`).
 */
const UNOFFICIAL_STATE: { label: string; tone: Tone; symbol: "info.circle" } = {
  label: "inoffiziell",
  tone: "info",
  symbol: "info.circle",
};

/**
 * The state a date that isn't certain carries: "inoffiziell" for the cohort's word, which wins over "geschätzt" (such a date is
 * both, and the estimate says less), else "geschätzt".
 */
export function guessState(
  event: Pick<StudyEvent, "estimated" | "unofficial">,
): { label: string; tone: Tone; symbol?: "info.circle" } | null {
  if (event.unofficial) return UNOFFICIAL_STATE;
  return event.estimated ? { label: "geschätzt", tone: "warn" } : null;
}

/** `guessState`'s word alone, for a line that writes states as words ("Prüfung 12.02. (inoffiziell)"). */
export function guessWord(event: Pick<StudyEvent, "estimated" | "unofficial">): string | null {
  return guessState(event)?.label ?? null;
}

/** What the chat says of a session, as a box and the sheet write it: "Fällt aus", "ab 08:30", "bis 11:00", "08:30–11:00", the room. */
export function unofficialWords(hint: UnofficialHint, room: (room: string) => string = (r) => r): string {
  if (hint.cancelled) return "Fällt aus";
  const { startMinute: start, endMinute: end } = hint;
  const times =
    start !== undefined && end !== undefined
      ? timeRange(start, end)
      : start !== undefined
        ? `ab ${time(start)}`
        : end !== undefined
          ? `bis ${time(end)}`
          : null;
  return [times, hint.room !== undefined ? room(hint.room) : null].filter(Boolean).join(", ");
}

/** The official word on a hinted session, for the popup: "Offiziell: 08:15–09:45, Kupferbau, Hörsaal 1." */
export function officialWords(session: Session): string {
  if (session.unofficial?.cancelled) return "Offiziell findet die Lehrveranstaltung statt.";
  const said = session.unofficial ?? {};
  const slot =
    said.startMinute !== undefined || said.endMinute !== undefined
      ? timeRange(session.startMinute, session.endMinute)
      : null;
  const room = said.room !== undefined ? (session.room ?? "kein Raum angegeben") : null;
  return `Offiziell: ${[slot, room].filter(Boolean).join(", ")}.`;
}

/** VoiceOver's words for a hinted session: "inoffiziell: ab 08:30"; a widget's box, its room in the grid's form (`room`). */
export function unofficialLabel(hint: UnofficialHint | undefined, room?: (room: string) => string): string | null {
  return hint ? `inoffiziell: ${unofficialWords(hint, room)}` : null;
}

/**
 * A session's official time and room for a row's meta line ("08:15–09:45 · Kupferbau, Hörsaal 1"). What the chat says of it
 * goes beside, bound to the value it changes (`unofficialLabel`: "inoffiziell: ab 08:30"), never as a state of the whole row: a
 * pill "ⓘ inoffiziell" beside the date read as if the whole lesson were unofficial, and its ⓘ promised a tap a row of "Nächste
 * Termine" doesn't answer (review 18.11.).
 */
export function sessionSlotParts(session: Session): string {
  return joinParts(timeRange(session.startMinute, session.endMinute), session.room);
}
