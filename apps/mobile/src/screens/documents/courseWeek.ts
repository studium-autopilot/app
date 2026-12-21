import { isIsoDate, type IsoDate } from "@studium-autopilot/core";
import { lineRuns, type LineRun, type PageBlock, type PageLines, type UnitLinks } from "@studium-autopilot/uni";
import type { CoursePage } from "../../state/documents";
import { keepParts, keepsWhole, type LineRoom, partRuns, shortDate, textWidth } from "../../ui/text";
import { sentenceEnds } from "./diffPreview";

type TableBlock = Extract<PageBlock, { kind: "table" }>;

/** Where the reader cut out a course password. */
export const PASSWORD_LINE = "(Passwort steht in ILIAS)";

export const cellText = (lines: PageLines): string => lines.map((line) => line ?? PASSWORD_LINE).join(" ");

/** A cell's text as `cellText` joins it, in runs that keep its links (`lineRuns`). */
export function cellRuns(lines: PageLines, links: UnitLinks | undefined): LineRun[] {
  return lines.flatMap((line, index): LineRun[] => [
    ...(index > 0 ? [{ text: " ", target: null }] : []),
    ...(line === null ? [{ text: PASSWORD_LINE, target: null }] : lineRuns(line, index, links)),
  ]);
}

/** The page's tables in reading order, tables inside boxes included: the numbers `CoursePage.thisWeek` counts with. */
function tablesInOrder(blocks: readonly PageBlock[]): TableBlock[] {
  const tables: TableBlock[] = [];
  const visit = (list: readonly PageBlock[]): void => {
    for (const block of list) {
      if (block.kind === "box") visit(block.blocks);
      else if (block.kind === "table") tables.push(block);
    }
  };
  visit(blocks);
  return tables;
}

/** This week's rows of each table, by the table block, so a table can tint them. */
export function weekRows(page: CoursePage): Map<PageBlock, ReadonlySet<number>> {
  const tables = tablesInOrder(page.blocks);
  const rows = new Map<PageBlock, Set<number>>();
  for (const { table, row } of page.thisWeek) {
    const block = tables[table];
    if (block) rows.set(block, (rows.get(block) ?? new Set<number>()).add(row));
  }
  return rows;
}

/** One of this week's rows of a week plan, as "Diese Woche" says it. */
export interface WeekDigest {
  key: string;
  from: IsoDate;
  to: IsoDate;
  /** The head of the topic's column ("Vorlesung", "Themen"), which tells two tables of one week apart; null without one. */
  column: string | null;
  topic: string;
  /** The row's other filled cells, each after its column's head ("Tutorium: Übungsblatt 3"), in runs that keep their links. */
  details: LineRun[][];
}

/** A bare running number ("5"): the week's or session's, which the date already says. */
const RUNNING_NUMBER = /^\d{1,2}$/;
const NUMBER_HEAD = /^(woche|kw|nr\.?|sitzung)$/i;
/** A day or a range of days as week plans write them ("09.11.26", "09.11. - 14.11.", "21.12. bis 8.1."), and "Woche"/"KW 46". */
const DATE_WORDS =
  /\d{1,2}\.\s?\d{1,2}\.(?:\s?(?:\d{4}|\d{2})(?!\d))?(?:\s*(?:-|–|—|bis)\s*\d{1,2}\.\s?\d{1,2}\.(?:\s?(?:\d{4}|\d{2})(?!\d))?)?|\b(?:woche|kw)\b\.?(?:\s*\d{1,2}(?![\d.]))?/gi;

/** What a teacher wrote beside the date in its cell ("entfällt", "Dies academicus"), without the date, "Woche" and brackets. */
export function besideDate(text: string): string {
  const rest = text
    .replace(DATE_WORDS, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:·–—-]+|[\s,;:·–—-]+$/g, "");
  return rest.replace(/^\((.*)\)$/, "$1").trim();
}

/**
 * This week's rows by what they say: the dated cell becomes the date, a running week number before it (or under "Woche") goes,
 * the first other filled cell is the topic and its column's head names the table, the rest follow as "Head: value". Words beside
 * the date ("entfällt") stay, first after the topic, or as the topic when nothing else is filled. "Woche 5 · Woche 09.11.26"
 * and "Woche 4 · 09.11. - 14.11." in one week read as two weeks (Philip, 12.11.).
 */
export function weekDigest(page: CoursePage, today: IsoDate): WeekDigest[] {
  const tables = tablesInOrder(page.blocks);
  return page.thisWeek.flatMap(({ table, row, cell: dated, from, to }) => {
    const rows = tables[table]?.rows;
    const cells = rows?.[row];
    if (!rows || !cells) return [];
    const head = rows[0] ?? [];
    const links = tables[table]?.links?.[row];
    const fields = cells.flatMap((cell, column) => {
      const value = cellText(cell);
      const name = cellText(head[column] ?? []);
      if (
        column === dated ||
        value === "" ||
        (RUNNING_NUMBER.test(value) && (column < dated || NUMBER_HEAD.test(name)))
      )
        return [];
      const runs = cellRuns(cell, links?.[column]).map((run) => ({ ...run, text: cellDates(run.text, today) }));
      return [{ head: name, value: cellDates(value, today), runs }];
    });
    const note = besideDate(cellText(cells[dated] ?? []));
    const [topic, ...rest] = fields;
    const plain = (text: string): LineRun => ({ text, target: null });
    const details = [
      ...(note ? [[plain(note)]] : []),
      ...rest.map((field) => (field.head ? [plain(`${field.head}: `), ...field.runs] : field.runs)),
    ];
    if (!topic) return note ? [{ key: `${table}-${row}`, from, to, column: null, topic: note, details: [] }] : [];
    return [{ key: `${table}-${row}`, from, to, column: topic.head || null, topic: topic.value, details }];
  });
}

/**
 * The details as `keepParts` keeps a meta line's parts, each judged on its whole text: a short one stays on one line, head and
 * value together ("Video: Aufzeichnung"); a longer one may break after its head ("Vorlesungsaufzeichnung: / Aufzeichnung"),
 * only its number ties kept. Judged per run, a head alone was short, so its space became a no-break one and glued it to the
 * value, which then broke mid-word. A link's text stays its name, so it reads and taps as one (`linkName` keeps a short one whole).
 * `room`: the line they are set in; a detail kept whole must fit it too, else it breaks after its head (at twice the size on a
 * 320 pt phone "Tutorium: Übungsblatt 5" was wider than the line and broke before its "5").
 */
export function keptDetails(details: readonly LineRun[][], room?: LineRoom): LineRun[][] {
  return details.map((runs) => {
    const whole = runs.map((run) => run.text).join("");
    const keep = keepsWhole(whole) && (!room || textWidth(whole, room.face, room.size) <= room.width) ? Infinity : 0;
    return runs.map((run) => (run.target ? run : { ...run, text: keepParts(run.text, keep, room) }));
  });
}

/** A topic longer than this splits after its first sentence: the sentence as the row's title, the rest in full under it. */
const TOPIC_TITLE = 90;

/**
 * "Maßzahlen zur Beschreibung von Verteilungen" (a title without its full stop) over the rest of a long topic; a short one, or
 * one without an early sentence end, whole.
 */
export function topicLines(topic: string): { title: string; rest: string } {
  const end = topic.length > TOPIC_TITLE ? sentenceEnds(topic).find((at) => at <= TOPIC_TITLE) : undefined;
  return end === undefined
    ? { title: topic, rest: "" }
    : { title: topic.slice(0, end).replace(/\.$/, ""), rest: topic.slice(end).trim() };
}

/** A cell of a table row on a phone: its column's head and its text as runs (`cellRuns`). */
export interface RowCell {
  head: string;
  runs: readonly LineRun[];
}

/**
 * A table row in one line for a phone: its filled cells joined, a bare number after its column's head ("Woche 6 · 16.11.2026 ·
 * Integrale · Blatt 5"), since a number alone doesn't say what it counts; other cells say it themselves. In runs, so a cell's
 * links stay links ("… · Integrale · Aufzeichnung").
 */
export function rowRuns(cells: readonly RowCell[], today: IsoDate): LineRun[] {
  return joinRuns(
    cells.map(({ head, runs }): LineRun[] | null => {
      const value = runs.map((run) => run.text).join("");
      if (value === "") return null;
      if (/^\d+$/.test(value) && head)
        return [{ text: `${head} ${value}`, target: runs.find((run) => run.target)?.target ?? null }];
      return runs.map((run) => ({ ...run, text: cellDates(run.text, today) }));
    }),
  );
}

/** Parts in runs joined by " · " as `partRuns` joins them, each separator a plain run of its own; null or [] where a part is missing. */
export function joinRuns(parts: readonly (LineRun[] | null)[]): LineRun[] {
  const texts = parts.map((runs) => (runs?.length ? runs.map((run) => run.text).join("") : null));
  const joined = partRuns(texts);
  return parts.flatMap((runs, index): LineRun[] => {
    if (!runs?.length) return [];
    // `partRuns` puts the separator in front of each part after the first; it stands as a run of its own before the cell's.
    const part = joined[index] ?? "";
    const separator = part.slice(0, part.length - (texts[index] ?? "").length);
    return separator ? [{ text: separator, target: null }, ...runs] : runs;
  });
}

/**
 * A date a teacher wrote in full ("09.11.2026") the app's way (review o1: years inside the study year): "Mo 09.11.", the year
 * only outside the current study year (`shortDate`). Anything that isn't a real date stays as written.
 */
export function cellDates(text: string, today: IsoDate): string {
  return text.replace(/\b(\d{1,2})\.(\d{1,2})\.(\d{4})\b/g, (whole, day: string, month: string, year: string) => {
    const date = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    return isIsoDate(date) ? shortDate(date, today) : whole;
  });
}
