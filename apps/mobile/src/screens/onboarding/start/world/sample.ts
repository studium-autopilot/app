import { textWidth } from "../../../../ui/text";
import type { RoadBox, RoadDay, RoadFlag, RoadKind } from "./roadModel";

/** Before the app knows anything of the student its tiles say what they are, not whose: nobody's timetable is made up. */
type Said = "Vorlesung" | "Übung" | "Seminar" | "Tutorium" | "Abgabe" | "Klausur";

/** The hours a day of these weeks has, from eight on. */
export const SAMPLE_HOURS = 10;

/** Column, first and last hour, what it is, the module's colour, and whether it stands only every other week. */
const WEEK: readonly (readonly [number, number, number, Said, number, boolean?])[] = [
  [0, 8, 10, "Vorlesung", 1],
  [0, 12, 14, "Übung", 2],
  [0, 15, 17, "Vorlesung", 3],
  [1, 10, 12, "Vorlesung", 4],
  [1, 13, 14, "Tutorium", 1, true],
  [1, 14, 16, "Übung", 5],
  [2, 9, 11, "Vorlesung", 2],
  [2, 12, 13, "Abgabe", 0],
  [2, 14, 16, "Seminar", 6],
  [3, 8, 10, "Vorlesung", 5],
  [3, 11, 13, "Übung", 4],
  [3, 14, 16, "Vorlesung", 6],
  [4, 10, 12, "Vorlesung", 3],
  [4, 13, 15, "Übung", 1, true],
];
/** An exam season's weeks: few things, all of one kind. */
const EXAMS: readonly (readonly [number, number, number])[] = [
  [1, 9, 11],
  [3, 14, 16],
];

const TEXT = 12.5;

function boxOf(
  at: { column: number; from: number; to: number; said: Said; colour: number },
  size: { column: number; hour: number },
  empty: boolean,
): RoadBox {
  const { column, from, to, said, colour } = at;
  const x = column * size.column + 1.5;
  const width = size.column - 3;
  const look = empty
    ? "empty"
    : said === "Abgabe"
      ? "due"
      : said === "Klausur"
        ? "exam"
        : said === "Vorlesung"
          ? "lecture"
          : "outlined";
  const pad = look === "due" || look === "exam" || empty ? 7 : 8;
  return {
    ...{ x, y: (from - 8) * size.hour + 0.5, width, height: (to - from) * size.hour - 1.5 },
    of: `${said} ${column} ${from}`,
    look,
    colour,
    lines: [
      {
        ...{ text: said, x: pad, y: 17.5, room: width - pad - 4 },
        // A little wider than its tile a word gets smaller, never cut.
        size: Math.min(TEXT, (TEXT * (width - pad - 4)) / textWidth(said, "bold", TEXT)),
        ...{ bold: true, tone: "lead" },
      },
    ],
  };
}

/** One week of them. */
export function sampleBoxes(
  kind: RoadKind,
  index: number,
  days: readonly RoadDay[],
  column: number,
  hour: number,
  how: "said" | "empty",
): RoadBox[] {
  const teaches = (at: number) => days.some((day) => day.column === at);
  const empty = how === "empty";
  if (kind === "exam")
    return EXAMS.filter(([at]) => teaches(at)).map(([at, from, to]) =>
      boxOf({ column: at, from, to, said: "Klausur", colour: 0 }, { column, hour }, empty),
    );
  if (kind !== "lecture") return [];
  return WEEK.filter(([at, , , , , other]) => teaches(at) && !(other && index % 2 !== 0)).map(
    ([at, from, to, said, colour]) => boxOf({ column: at, from, to, said, colour }, { column, hour }, empty),
  );
}

/** Flags only where a day is: on bare ground one would stand for nothing. */
export function sampleFlags(kind: RoadKind, index: number, days: readonly RoadDay[]): RoadFlag[] {
  if (kind === "exam") return EXAMS.map(([column]) => ({ kind: "exam", column, up: 0.62 }));
  return kind === "lecture" && index >= 0 && days.some((day) => day.column === 2)
    ? [{ kind: "deadline", column: 2, up: 0.53 }]
    : [];
}
