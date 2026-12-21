import type { GridItem, UnofficialHint } from "@studium-autopilot/core";
import { roomFit, roomForm, type RoomStyle } from "./boxLines";
import { keepRoom, time } from "../text/format";
import { UNOFFICIAL_MARK, unofficialWords } from "../text/unofficial";

/** The series' usual room and time for a changed session. */
export type UsualSlot = { room?: string; startMinute: number } | null | undefined;

/**
 * What changed this time: "Fällt aus", "Kupferbau, Hörsaal 25 statt Neue Aula, Hörsaal 10", "10:00 statt 08:00". A room breaks
 * only after its comma (`keepRoom`): the struck old room tore as "Hörsaal / 10" (review o2).
 */
export function exceptionText(item: GridItem, usual: UsualSlot): string | null {
  if (item.cancelReason) return "Fällt aus";
  if (item.status !== "changed") return null;
  if (usual && usual.startMinute !== item.startMinute)
    return `${time(item.startMinute)} statt ${time(usual.startMinute)}`;
  if (item.room) return usual?.room ? `${keepRoom(item.room)} statt ${keepRoom(usual.room)}` : keepRoom(item.room);
  return "geändert";
}

/** A changed session at another time than the series' usual one: its note says the time, not the room (`exceptionForms`). */
export function timeMoved(item: GridItem, usual: UsualSlot): boolean {
  return !item.cancelReason && item.status === "changed" && !!usual && usual.startMinute !== item.startMinute;
}

/**
 * A changed session in another room than the series' usual one. Where the note says the time, the room line after it is that
 * change too and takes the change's colour (`roomLineColour`): E210, moved to 16:00 and into Brechtbau, Raum 037, read "Brechtbau,
 * Raum 037" in grey, as its usual room.
 */
export function roomChanged(item: GridItem, usual: UsualSlot): boolean {
  return !item.cancelReason && item.status === "changed" && !!item.room && !!usual?.room && usual.room !== item.room;
}

/**
 * What changed, in the forms a box tries, longest first: "Kupferbau, HS 25 statt Neue Aula, HS 10", then the new room alone
 * ("neuer Raum" said that it moved but not where to, review 11.11.), then "neuer Raum" where the box can't write the new room
 * (else the amber box said nothing of the change); "10:00 statt 08:00", then "ab 10:00". Rooms are written in the grid's one
 * form (`RoomStyle`; in a box too narrow for a word of it, the next form that keeps it whole, `roomFit` at `width`) and break
 * only after their comma (`keepRoom`). The session sheet has the whole story.
 */
export function exceptionForms(item: GridItem, usual: UsualSlot, style: RoomStyle, width = Infinity): string[] {
  if (item.cancelReason) return ["Fällt aus"];
  if (item.status !== "changed") return [];
  if (usual && usual.startMinute !== item.startMinute)
    return [`${time(item.startMinute)} statt ${time(usual.startMinute)}`, `ab ${time(item.startMinute)}`];
  if (!item.room) return ["geändert"];
  const form = (room: string) => keepRoom(roomFit(room, width, "bold", style) ?? roomForm(room, style));
  const room = form(item.room);
  return usual?.room ? [`${room} statt ${form(usual.room)}`, room, "neuer Raum"] : [room, "neuer Raum"];
}

/** A run of one line, struck through where it says what the session was ("statt ~~HS 1~~"). */
export interface LinePart {
  text: string;
  struck: boolean;
}

/** An exception's lines as runs: what follows "statt" struck through, across lines (an iPhone's box sets its own lines). */
export function struckRuns(lines: readonly string[]): LinePart[][] {
  let after = false;
  return lines.map((line) => {
    const parts: LinePart[] = [];
    for (const word of line.split(" ")) {
      const last = parts[parts.length - 1];
      if (last && last.struck === after) last.text += ` ${word}`;
      else {
        // The space before what is struck stays unstruck.
        if (last) last.text += " ";
        parts.push({ text: word, struck: after });
      }
      if (word === "statt") after = true;
    }
    return parts;
  });
}

/**
 * What the cohort's chat says of this session (`GridItem.unofficial`), in the forms a box tries, longest first, each ending in
 * the ⓘ mark: "Fällt aus"; "ab 08:30, HS 21", then "ab 08:30"; a room as `exceptionForms` writes it. It takes the place of the
 * official change in the box (whose colour still says that one); the session sheet has both.
 */
export function unofficialForms(hint: UnofficialHint, style: RoomStyle, width = Infinity): string[] {
  if (hint.cancelled) return [`Fällt aus${UNOFFICIAL_MARK}`];
  const form = (room: string) => keepRoom(roomFit(room, width, "bold", style) ?? roomForm(room, style));
  const { room, ...times } = hint;
  const forms = [unofficialWords(hint, form), unofficialWords(times), room !== undefined ? form(room) : ""].filter(
    Boolean,
  );
  return forms.filter((one, i) => forms.indexOf(one) === i).map((one) => `${one}${UNOFFICIAL_MARK}`);
}
