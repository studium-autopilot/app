/** What stands under the poster, as type: the next dates by their day, then the figures. */
import type { IsoDate } from "@studium-autopilot/core";
import { joinParts, minutes, monthShort, shortDate, weekdayShort } from "../../../../ui/text";
import { NOT_LOADED } from "../../emptyTiles";
import { hours } from "../blocks";
import type { Day } from "../dayTypes";

export interface DateColumn {
  key: "deadline" | "exam" | "test";
  /** The day and its month, or null where there is no date (`quiet` then). */
  number: { day: string; month: string } | null;
  quiet: string | null;
  title: string;
  line: string;
  soon: boolean;
  open: (() => void) | undefined;
  label: string;
}

const numberOf = (date: IsoDate) => ({
  day: String(Number(date.slice(8))),
  month: monthShort(Number(date.slice(5, 7))),
});

/** The next deadline, the next exam and an interim test before it, the soonest first. */
export function datesOf(day: Day): DateColumn[] {
  const { today, deadline, exam, test, noDeadline, noExam, learn } = day;
  const dated = [
    deadline ? { key: "deadline" as const, item: deadline } : null,
    exam ? { key: "exam" as const, item: exam } : null,
    test ? { key: "test" as const, item: test } : null,
  ]
    .filter((entry) => entry !== null)
    .sort((a, b) => (a.item.date < b.item.date ? -1 : a.item.date > b.item.date ? 1 : 0))
    .map(({ key, item }): DateColumn => {
      // A window says that it runs, or when it opens: its day alone is only its end.
      const [state] = /^(läuft|öffnet [^·]*[^·\s])/.exec(item.when) ?? [];
      const line = [state, weekdayShort(item.date), item.distance, item.at, item.guess].filter(Boolean).join(", ");
      return {
        key,
        number: numberOf(item.date),
        quiet: null,
        title: item.title,
        line,
        soon: item.soon,
        open: item.open,
        label: joinParts(
          key === "deadline" ? "Nächste Frist" : key === "exam" ? "Nächste Prüfung" : null,
          item.title,
          shortDate(item.date, today),
          line,
        ),
      };
    });
  const quiet = (
    key: DateColumn["key"],
    title: string,
    value: string,
    line: string,
    open?: () => void,
  ): DateColumn => ({
    key,
    number: null,
    quiet: value,
    title,
    line,
    soon: false,
    open,
    label: joinParts(title, value, line),
  });
  // Before the first data every place would say the same: once is enough.
  if (nothingLoaded(day)) {
    const all = learn?.value === NOT_LOADED ? "Fristen, Prüfungen und Lernplan" : "Fristen und Prüfungen";
    return [quiet("deadline", all, NOT_LOADED, "")];
  }
  return [
    ...dated,
    ...(deadline ? [] : [quiet("deadline", "Nächste Frist", noDeadline.value, noDeadline.sub ?? "")]),
    ...(noExam ? [quiet("exam", "Nächste Prüfung", noExam.value, "", noExam.open)] : []),
  ];
}

/** Neither dates nor exams are there yet: one line says it for all. */
const nothingLoaded = ({ deadline, noDeadline, noExam }: Day) =>
  !deadline && noDeadline.value === NOT_LOADED && noExam?.value === NOT_LOADED;

export interface Figure {
  key: "documents" | "cards" | "learn";
  value: string;
  /** A word in the number's place. */
  word: boolean;
  caption: string;
  second: string | null;
  open: () => void;
  label: string;
}

/** New documents, cards due, today's part of the Lernplan; what is zero stays away. */
export function figuresOf(day: Day): Figure[] {
  const { documents, cards, learn } = day;
  const figures: Figure[] = [];
  if (documents)
    figures.push({
      key: "documents",
      value: String(documents.count),
      word: false,
      caption: "neu in ILIAS",
      second: null,
      open: documents.open,
      label: `${documents.count} neu in ILIAS`,
    });
  if (cards.count) {
    const caption = cards.count === 1 ? "Karte fällig" : "Karten fällig";
    figures.push({
      key: "cards",
      value: String(cards.count),
      word: false,
      caption,
      second: null,
      open: cards.open,
      label: `${cards.count} ${caption}`,
    });
  }
  if (learn) {
    const { open, spent } = learn;
    const done = spent ? `${minutes(spent)} abgehakt` : null;
    const label = joinParts("Lernen", learn.value, learn.sub);
    const common = { key: "learn" as const, second: done, open: learn.go, label };
    if (open)
      figures.push({
        ...common,
        value: open < 60 ? String(open) : hours(open),
        word: false,
        caption: open < 60 ? "Min. zu lernen" : "Std. zu lernen",
      });
    else if (spent) figures.push({ ...common, value: "geschafft", word: true, caption: "Lernen heute" });
    // The cards due are a figure of their own.
    else if (!cards.count && !(learn.value === NOT_LOADED && nothingLoaded(day)))
      figures.push({
        ...common,
        value: learn.value,
        word: true,
        caption: "Lernen heute",
      });
  }
  return figures;
}
