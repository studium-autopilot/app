/**
 * When a group the student is in on ILIAS meets, from what ILIAS says of it, the surest first: a weekday with a time span in its
 * title; the sessions listed inside it; a weekday with a start alone in its title; a description that opens with the slot
 * ("Termin: Dienstag 10 - 12, HS 11"). Any other time in a description is free text ("Wir treffen uns dienstags 10 - 12"): a
 * guess, which only marks the group in the picker. An ILIAS group can't be overruled in the app, so a guess taken for it left
 * the student with a wrong week and hand-in dates of another weekday. A deadline or an office hour is no slot at all.
 */
import { parseGroupSlot, plainText, roomIn, slotOfDates, type GroupDate, type GroupSlot } from "./myGroup";

export interface IliasSlot {
  slot: GroupSlot;
  /** False: a guess from free text. */
  sure: boolean;
}

const LETTER = "A-Za-zÄÖÜäöüß";
/** What a weekday and time may belong to besides the group's class. */
const OTHER_USE =
  `(?:abgabe|abzugeben|abgeben|einreich|sprechst|sprechzeit|fragest|anmeld|registration|registrier|office hour|consultation` +
  `|deadline|submi|hand(?:ed)?[ -]?in(?![${LETTER}])|(?<![${LETTER}])(?:frist|due|exam|klausur|vorbesprechung)(?![${LETTER}]))`;
const OTHER_BEFORE = new RegExp(`${OTHER_USE}|(?<![${LETTER}])(?:bis|by|until|before|vor)(?: zum)?\\s*$`, "i");
/** Right behind the time ("Di 10 - 12 Sprechstunde"), but not a remark of its own ("Di 10 - 12, Anmeldung bis 20.10."). */
const OTHER_AFTER = new RegExp(
  `^[\\s,;:–—-]*(?:Uhr(?![${LETTER}])[\\s,;:–—-]*)?${OTHER_USE}[${LETTER}]*(?![${LETTER}]|\\s+(?:bis|ab|über|via|by|until|from|nach|per|in|on)(?![${LETTER}]))`,
  "i",
);
/** What may stand before the slot that opens a description: words for a class or its time, and the semester. */
const OPENING = new RegExp(
  `^[\\s,;:–—-]*(?:(?:(?:Termine?|Zeit|Uhrzeit|Wann|Ort|und|Time|When|Schedule|wöchentlich|jeden|jeweils|immer|every|weekly|am|on` +
    `|Übungsgruppe|Übung|Tutorium|Tutorial|Gruppe|Group)(?:\\s\\d{1,3})?|(?:WS|WiSe|SS|SoSe|Wintersemester|Sommersemester)\\s?[\\d/]+)` +
    `(?![${LETTER}\\d])[\\s,;:–—-]*)*$`,
  "i",
);

/** `dates`: the group's sessions in its semester. */
export function slotOfGroup(title: string, description: string, dates: readonly GroupDate[]): IliasSlot | null {
  const head = plainText(title);
  const body = plainText(description);
  const named = ofClass(head);
  const inRoom = (slot: GroupSlot): IliasSlot => {
    const room = slot.room ?? roomIn(body);
    return { slot: { ...slot, ...(room ? { room } : {}) }, sure: true };
  };
  if (named?.endMinute !== undefined) return inRoom(named);
  const usual = slotOfDates(dates);
  if (usual) return { slot: usual, sure: true };
  if (named) return inRoom(named);

  const text = `${head} · ${body}`;
  const start = text.length - body.length;
  const read = parseGroupSlot(text);
  if (!read || read.slot.endMinute === undefined || read.time < start) return null;
  const lead = text.slice(start, read.from >= start ? read.from : read.time);
  if (OTHER_BEFORE.test(lead) || OTHER_AFTER.test(text.slice(read.to))) return null;
  return { slot: read.slot, sure: OPENING.test(lead) };
}

/** The slot a title names, unless it is a deadline's or an office hour's. */
function ofClass(title: string): GroupSlot | null {
  const read = parseGroupSlot(title);
  if (!read || OTHER_BEFORE.test(title.slice(0, read.from)) || OTHER_AFTER.test(title.slice(read.to))) return null;
  return read.slot;
}
