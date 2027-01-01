/** The numbers under Heute's picture, each below what it is in it: Lernen, ECTS and the Gesamtnote. */
import type { EctsSummary } from "@studium-autopilot/core";
import { decimal, ects as ectsText, joinParts } from "../../../ui/text";
import type { DeskView } from "../desk/deskModel";
import type { HillView } from "../hill/hillModel";

export interface PanoramaNumber {
  key: "learn" | "ects" | "grade";
  title: string;
  /** The title is words, set smaller than a number. */
  inWords: boolean;
  /** What the number is. */
  line: string | null;
  /** What goes with it where there is room: the cards due. */
  more: string | null;
  /** The Zielnote, beside the grade it measures. */
  goal: string | null;
  /** The whole for a screen reader. */
  label: string;
  href: "/lernplan" | "/karteikarten" | "/studium";
}

/** `hill` and `ects` are null for a programme whose regulations the app doesn't have: only its cards count. */
export function numbersOf(desk: DeskView, ects: EctsSummary | null, hill: HillView | null): readonly PanoramaNumber[] {
  const learn: PanoramaNumber = {
    key: "learn",
    title: desk.title,
    inWords: desk.inWords,
    line: desk.line,
    more: desk.cardsLine,
    goal: null,
    label: desk.label,
    href: ects && hill ? "/lernplan" : "/karteikarten",
  };
  if (!ects || !hill) return [learn];
  const total = ects.complete ? "alles geschafft" : `von ${decimal(ects.total)}`;
  return [
    learn,
    {
      key: "ects",
      title: ectsText(ects.earned),
      inWords: false,
      line: total,
      more: null,
      goal: null,
      label: joinParts(`${ectsText(ects.earned)} ${total}`),
      href: "/studium",
    },
    {
      key: "grade",
      title: hill.title,
      inWords: hill.inWords,
      // Without a grade the title says what is missing, and the goal stands under it.
      line: hill.inWords ? (hill.lacking ?? hill.goalLine) : "Gesamtnote",
      more: null,
      goal: hill.inWords ? null : hill.goalLine,
      label: hill.label,
      href: "/studium",
    },
  ];
}
