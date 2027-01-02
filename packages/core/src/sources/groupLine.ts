/** What a line of an ILIAS group's description holds: nothing but when and where the group meets, or more. */
import { DATE, parseGroupSlot, ROOM, weekdaysIn } from "./myGroup";

const DATES = new RegExp(`${DATE.source}(?:[\\s,–-]*(?:und|and|bis|to)?\\s?${DATE.source})+`, "gi");
const FIRST_DATE = new RegExp(
  `\\b(?:ab|seit|vom|from|starting|beginn|start|erster termin)(?: dem| am)?:?\\s?${DATE.source}`,
  "gi",
);

/** A single date, which makes the time beside it a one-off: not a run of dates, nor the first ("ab 20.10."). */
export function loneDate(text: string): boolean {
  return text.replace(DATES, " ").replace(FIRST_DATE, " ").search(DATE) >= 0;
}

const SEMESTER = /\b(?:WS|WiSe|SS|SoSe|Wintersemester|Sommersemester)\s?\d[\d/]*/gi;
const TUTOR =
  /(?<![A-Za-zÄÖÜäöüß])(?:Tutor(?:in)?|Leitung|Dozent(?:in)?|Übungsleit(?:er|erin|ung)|Instructor)\s?:\s?(?:[A-ZÄÖÜ][A-Za-zÄÖÜäöüß.-]*\s?){1,4}/g;
const PLACE =
  /(?<![A-Za-zÄÖÜäöüß])[A-ZÄÖÜ][a-zäöüß-]*(?:straße|strasse|str\.|platz|bau|gebäude|weg|gasse|aula)(?:\s\d+[a-z]?)?(?![A-Za-zÄÖÜäöüß\d])/g;
const GROUP =
  /(?<![A-Za-zÄÖÜäöüß])(?:Übungsgruppe|Gruppe|Group|Tutorium|Tutorial|Übung)\s(?:\d{1,3}[a-z]?|[A-H])(?![A-Za-zÄÖÜäöüß\d])/gi;
/** A room without its word ("E02"), and a time. */
const BARE_ROOM = /(?<![A-Za-zÄÖÜäöüß\d])[A-Z]\s?\d+(?:[.,]\d+)?(?![A-Za-zÄÖÜäöüß\d])/g;
const TIME = /(?<![\d.])\d{1,2}(?:\s?[:.]\s?\d{2})?(?![\d.]*\d)/g;
const WORD = /[A-Za-zÄÖÜäöüß\d]+/g;
const SLOT_WORDS = new Set(
  (
    "termin termine übungstermin zeit uhrzeit wann wo ort raum time when where place location room schedule meeting " +
    "uhr h c s t ct st am pm a p m um at von from bis to und and im in der dem the on jeden je jeweils immer every each " +
    "weekly wöchentlich regelmäßig übungsgruppe übung tutorium tutorial exercise gruppe group präsenz online zoom"
  ).split(" "),
);

/** The line says when and where the group meets, and nothing else ("Termin: Dienstag 10 - 12 Uhr, HS 11"). */
export function onlySlot(line: string): boolean {
  let rest = [TUTOR, DATES, FIRST_DATE, SEMESTER, ROOM, PLACE, GROUP].reduce(
    (text, part) => text.replace(part, " "),
    line,
  );
  if (rest.search(DATE) >= 0) return false;
  for (const { from, to } of weekdaysIn(rest).reverse()) rest = `${rest.slice(0, from)} ${rest.slice(to)}`;
  rest = rest.replace(TIME, " ").replace(BARE_ROOM, " ");
  return [...rest.matchAll(WORD)].every(([word]) => SLOT_WORDS.has(word.toLowerCase()));
}

/** The room a line names, also without a time ("Raum: SR 105"). */
export function roomOfLine(line: string): string | undefined {
  const timed = weekdaysIn(line).length > 0 ? line : `Montag 10 - 12, ${line}`;
  return parseGroupSlot(timed)?.slot.room;
}
