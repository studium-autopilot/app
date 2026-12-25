/** The words in the face and under it, and whether they have room inside. */
import { displayWidth, shortDate, textWidth, time } from "../../../../ui/text";
import { kindOf, span } from "../blocks";
import type { Day } from "../dayTypes";
import { doorName } from "./entryList";
import { chord, innerOf, LARGE } from "./marks";

export interface CentreWords {
  before: string;
  value: string;
  unit: string;
  /** What the number is about, in the serif: the class, the break, or that nothing is on. */
  name: string;
  /** Its room over its building, or until when a break lasts. */
  place: string;
  under: string;
}

const comma = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ");

export function centreWords(day: Day): CentreWords {
  const { lead, big, pause, empty } = day;
  if (!lead)
    return {
      before: "",
      value: time(day.minute),
      unit: "",
      name: empty?.title ?? "",
      place: "",
      under: (empty?.meta ?? "").replace(/\s·\s/g, ", "),
    };
  if (day.moment === "far") {
    const date = shortDate(day.date, day.today);
    // Before an exam the days count to it; a break's own name would say that the break ends there.
    const about = lead.exam || !pause ? { name: lead.name, place: date } : { name: pause, place: `weiter am ${date}` };
    return { before: big.before, value: big.value, unit: big.unit, ...about, under: "" };
  }
  const { door } = lead;
  return {
    before: big.before,
    value: big.value,
    unit: big.unit,
    name: lead.name,
    place: door ? doorName(door) : (lead.place ?? ""),
    under: door?.building ?? "",
  };
}

/** The line under the face: what kind of class it is and its hours, on another day with its date. */
export function captionOf(day: Day): string {
  const { lead } = day;
  if (!lead || day.moment === "far") return "";
  return comma(
    kindOf(lead),
    day.away > 1 && shortDate(day.date, day.today),
    lead.timed && span(lead),
    // An exam without an hour has only its day.
    !lead.timed && day.away === 0 && "ohne Uhrzeit",
  );
}

/** The name's size in the face and the smallest it may take there. */
export const NAME = 22;
const LEAST = 16;
/** Between a name and the figures beside it. */
const AIR = 12;

/** A name on one line, or on two of about the same width. */
export function nameLines(name: string, room: number, size = LEAST): string[] {
  if (displayWidth(name, size) <= room) return [name];
  const words = name.split(" ");
  const cuts = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]);
  const wide = (lines: readonly string[]) => Math.max(...lines.map((line) => displayWidth(line, LEAST)));
  return cuts.sort((a, b) => wide(a) - wide(b))[0] ?? [name];
}

/** The number's size, by the face's. */
export const numberOf = (value: string, size: number) => size * (value.length > 3 ? 0.155 : 0.18);
/** The lines of the words over and under the name. */
const WORD = 19;
const UNDER = 18;
/** The room's sizes, the first that fits. */
const PLACE = [15, 13];

/** What stands in the face, or null where the class's name or room doesn't fit there and goes under it. */
export function centreFit(words: CentreWords, size: number, scale: number) {
  if (scale > LARGE) return null;
  const inner = innerOf(size);
  const room = chord(inner, size * 0.09) - AIR;
  const lines = nameLines(words.name, room);
  const width = Math.max(...lines.map((line) => displayWidth(line, NAME))) * scale * 1.03;
  const nameSize = Math.min(NAME, (NAME * room) / width);
  if (nameSize < LEAST - 1) return null;
  const low = chord(inner, size * 0.2);
  const under = textWidth(words.under, "regular", 13) * scale;
  const underLines = Math.ceil(under / low);
  if (underLines > 2) return null;
  const height =
    numberOf(words.value, size) +
    lines.length * nameSize * 1.2 +
    scale * ((words.before ? WORD : 0) + (words.place ? WORD + 1 : 0) + underLines * UNDER);
  // The lowest line has the least of the circle, measured where its letters stand.
  const last = chord(inner, height / 2 - UNDER / 4);
  const placeSize = PLACE.find(
    (points) => textWidth(words.place, "semibold", points) * scale <= (under ? chord(inner, size * 0.15) : last),
  );
  return placeSize === undefined || Math.min(under, low) > last ? null : { lines, nameSize, placeSize, low };
}
