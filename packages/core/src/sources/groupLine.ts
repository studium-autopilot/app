/** What a line of an ILIAS group's description holds: nothing but when and where the group meets, or more. */
import { DATE, parseGroupSlot, ROOM, weekdaysIn } from "./myGroup";

/** "20.10.", also without its last point before a comma, or with the month's name. */
const ANY_DATE =
  `(?:${DATE.source}|\\d{1,2}\\.(?:0?[1-9]|1[0-2])(?=\\s?,)` +
  `|\\d{1,2}\\.\\s?(?:Jan|Feb|März|Apr|Mai|Jun|Jul|Aug|Sep|Okt|Nov|Dez)[a-z]*(?:\\s\\d{4})?)`;
const ONE_DATE = new RegExp(ANY_DATE, "i");
const DATES = new RegExp(`${ANY_DATE}(?:[\\s,–-]*(?:und|and|bis|to)?\\s?${ANY_DATE})+`, "gi");
const FIRST_DATE = new RegExp(
  `\\b(?:ab|seit|vom|from|starting|beginn|start|erster termin)(?: dem| am)?:?\\s?${ANY_DATE}`,
  "gi",
);

/** A single date, which makes the time beside it a one-off: not a run of dates, nor the first ("ab 20.10."). */
export function loneDate(text: string): boolean {
  return ONE_DATE.test(text.replace(DATES, " ").replace(FIRST_DATE, " "));
}

const SEMESTER = /\b(?:WS|WiSe|SS|SoSe|Wintersemester|Sommersemester)\s?\d[\d/]*/gi;
/** A tutor and their name, up to the next word with a colon ("Tutor: Jonas Beispiel Termin: …"). */
const TUTOR =
  /(?<![A-Za-zÄÖÜäöüß])(?:Tutor(?:[/*:]?in)?|Leitung|Dozent(?:in)?|Übungsleit(?:er|erin|ung)|Instructor)\s?:\s?(?:[A-ZÄÖÜ][A-Za-zÄÖÜäöüß.-]*(?![A-Za-zÄÖÜäöüß.-]|\s?:)\s?){1,4}/g;
const PLACE =
  /(?<![A-Za-zÄÖÜäöüß])[A-ZÄÖÜ][A-Za-zÄÖÜäöüß-]*(?:stra(?:ß|ss)e|str\.|platz|[Bb]au|gebäude|zentrum|weg|gasse|aula)(?:\s\d+[a-z]?)?(?![A-Za-zÄÖÜäöüß\d])/g;
const GROUP =
  /(?<![A-Za-zÄÖÜäöüß])(?:Übungsgruppe|Gruppe|Group|Tutorium|Tutorial|Übung)\s(?:\d{1,3}[a-z]?|[A-H])(?![A-Za-zÄÖÜäöüß\d])/gi;
/** "c.t.", "p.m.", "14-täglich". */
const TIME_WORDS = /\b(?:[cs]\.?\s?t|[ap]\.?m)\b\.?|\b14-?\s?täg(?:lich|ig)\b/gi;
/** A room without its word ("E02"), and a time. */
const BARE_ROOM = /(?<![A-Za-zÄÖÜäöüß\d])[A-Z]\s?\d+(?:[.,]\d+)?(?![A-Za-zÄÖÜäöüß\d])/g;
const TIME = /(?<![\d.])\d{1,2}(?:\s?[:.]\s?\d{2})?(?![\d.]*\d)/g;
const WORD = /[A-Za-zÄÖÜäöüß\d]+/g;
const SLOT_WORDS = new Set(
  (
    "termin termine übungstermin zeit uhrzeit wann wo ort raum time when where place location room schedule meeting " +
    "uhr h um at von from bis to und and am im in der dem the on jeden je jeweils immer every each weekly wöchentlich " +
    "regelmäßig übungsgruppe übung tutorium tutorial exercise gruppe group präsenz online hybrid via zoom " +
    "neue alte aula burse physik botanik archäologie audimax morgenstelle theologicum sand computerraum pc pool " +
    // A short weekday on a line of its own.
    "tag day mo di mi do fr sa"
  ).split(" "),
);

/** The line says when and where the group meets, and nothing else ("Termin: Dienstag 10 - 12 Uhr, HS 11"); none that ILIAS cut ("…"). */
export function onlySlot(line: string): boolean {
  if (/(?:…|\.\.\.)$/.test(line)) return false;
  let rest = [TUTOR, ROOM, DATES, FIRST_DATE, SEMESTER, PLACE, GROUP, TIME_WORDS].reduce(
    (text, part) => text.replace(part, " "),
    line,
  );
  if (ONE_DATE.test(rest)) return false;
  for (const { from, to } of weekdaysIn(rest).reverse()) rest = `${rest.slice(0, from)} ${rest.slice(to)}`;
  rest = rest.replace(TIME, " ").replace(BARE_ROOM, " ");
  return [...rest.matchAll(WORD)].every(([word]) => SLOT_WORDS.has(word.toLowerCase()));
}

/** The group's room, where a line names it, also without a time ("Raum: SR 105"); not the tutor's own. */
export function roomOfLine(line: string): string | undefined {
  const timed = weekdaysIn(line).length > 0;
  if (!timed && line.search(TUTOR) >= 0) return undefined;
  return parseGroupSlot(timed ? line : `Montag 10 - 12, ${line}`)?.slot.room;
}
