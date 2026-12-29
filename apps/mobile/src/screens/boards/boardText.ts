/** What a board's page and its tile say: the figures and entries in German, from core's numbers. */
import type { SFSymbol } from "expo-symbols";
import {
  addDays,
  boardLog,
  figureValue,
  mondayOf,
  type Board,
  type BoardColour,
  type BoardEntry,
  type BoardFigure,
  type BoardLog,
  type BoardSymbol,
  type Bucket,
  type ChartBlock,
  type ChartPoint,
  type IsoDate,
} from "@studium-autopilot/core";
import { count, dayMonth, decimal, joinParts, monthYear, weekdayLong } from "../../ui/text";
import type { BoardSender } from "../../data/boardRepo";
import { connectionName } from "../settings/assistantText";
import { thisDevice, type DeviceWord } from "../settings/storageText";

export const BOARD_ICONS: Readonly<Record<BoardSymbol, SFSymbol>> = {
  list: "list.bullet",
  book: "book",
  pencil: "pencil.line",
  chart: "chart.bar",
  clock: "clock",
  run: "figure.run",
  heart: "heart",
  star: "star",
  flag: "flag",
  food: "fork.knife",
};

export const boardHref = (id: string) => `/eigene/${encodeURIComponent(id)}`;

/** "7.850", "62,5": at most two decimals, thousands apart. */
export function amount(value: number, unit?: string): string {
  const [whole = "", part] = decimal(value, 2).split(",");
  return `${whole.replace(/\B(?=(\d{3})+$)/g, ".")}${part ? `,${part}` : ""}${unit ? `\u00a0${unit}` : ""}`;
}

/** A number as the form holds it, every digit the student may type (`typedAmount`): it goes back in as it was. */
export const typedText = (value: number): string => decimal(value, 4);

/** What a number field is called: its unit with it, unless the label says it already ("Geschriebene Wörter" in "Wörter"). */
export function fieldName(label: string, unit?: string): string {
  return !unit || label.toLowerCase().includes(unit.toLowerCase()) ? label : `${label} in ${unit}`;
}

/** "62,5" and "62.5" as typed, "12.000" as the app writes it, or null. */
export function typedAmount(text: string): number | null {
  const typed = text.trim();
  const trimmed = (/^-?[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(typed) ? typed.replace(/\./g, "") : typed).replace(
    ",",
    ".",
  );
  return /^-?\d{1,9}(\.\d{1,4})?$/.test(trimmed) ? Number(trimmed) : null;
}

const unitOf = (log: BoardLog | undefined, field: string | undefined) =>
  log?.fields.find((candidate) => candidate.id === field)?.unit;

export interface FigureText {
  value: string;
  sub?: string;
  /** The goal or the limit alone, for "1 / 3". */
  of?: string;
  /** Share of the goal, 0–1. */
  bar?: number;
  /** A limit passed. */
  over?: boolean;
}

export function figureText(
  board: Board,
  figure: BoardFigure,
  entries: readonly BoardEntry[],
  today: IsoDate,
): FigureText {
  const value = figureValue(figure, entries, today);
  const counts = figure.fold === "count" || figure.fold === "days";
  const unit = counts ? undefined : unitOf(boardLog(board, figure.log), figure.field);
  const text = value === null ? "–" : amount(value, unit);
  if (figure.limit !== undefined) {
    const share = (value ?? 0) / figure.limit;
    const of = amount(figure.limit, unit);
    return { value: text, sub: `höchstens ${of}`, of, bar: Math.min(1, share), over: share > 1 };
  }
  if (figure.goal === undefined) return { value: text };
  const of = amount(figure.goal, unit);
  return { value: text, sub: `Ziel ${of}`, of, bar: Math.min(1, (value ?? 0) / figure.goal) };
}

export interface LeadText {
  value: string;
  /** "von 12.000", "von höchstens 300". */
  of?: string;
  /** What is left: "noch 2", "Ziel erreicht", "20 € drüber". */
  left?: string;
  share?: number;
  /** The number itself where it counts entries or days. */
  count: number | null;
}

/** The headline on its page's field, with what is left to its goal or of its limit. */
export function leadText(board: Board, figure: BoardFigure, entries: readonly BoardEntry[], today: IsoDate): LeadText {
  const { value, bar } = figureText(board, figure, entries, today);
  const number = figureValue(figure, entries, today);
  const { fold, goal, limit } = figure;
  const unit = unitOf(boardLog(board, figure.log), figure.field);
  const counts = fold === "count" || fold === "days";
  // Counts say the bare number: "noch 2 Tage" under a goal of three training days a week read as time left.
  const said = (n: number) => amount(n, counts ? undefined : unit);
  const counted = { value, count: counts ? number : null };
  const share = bar === undefined ? {} : { share: bar };
  if (limit !== undefined) {
    const rest = limit - (number ?? 0);
    return {
      ...counted,
      ...share,
      of: `von höchstens ${amount(limit)}`,
      left: rest >= 0 ? `noch ${said(rest)}` : `${said(-rest)} drüber`,
    };
  }
  if (goal === undefined) return counted;
  const rest = goal - (number ?? 0);
  return { ...counted, ...share, of: `von ${amount(goal)}`, left: rest > 0 ? `noch ${said(rest)}` : "Ziel erreicht" };
}

/** Under a page while the relay is off: only it carries own pages. A device with iCloud hears that iCloud doesn't. */
export function onlyHereText(device: DeviceWord): string {
  const here = `Eigene Seiten gibt es nur auf ${thisDevice(device)}.`;
  return device === "iPhone" || device === "iPad" ? `${here} iCloud überträgt sie nicht.` : here;
}

export const WEEKDAY_LETTERS = ["M", "D", "M", "D", "F", "S", "S"] as const;
/** The week's marks as VoiceOver says them: "Montag, Mittwoch"; null before the first. */
export const daysDone = (marks: readonly boolean[], today: IsoDate): string | null =>
  marks.flatMap((done, day) => (done ? [weekdayLong(addDays(mondayOf(today), day))] : [])).join(", ") || null;

export const COLOUR_NAMES: Readonly<Record<BoardColour, string>> = {
  blue: "Blau",
  teal: "Türkis",
  violet: "Violett",
  sky: "Hellblau",
  green: "Grün",
  pink: "Pink",
};

/** Who made a page, after "von": a web assistant by its name, a program with what the consent page called it. */
export function madeBy(from: BoardSender): string {
  if (from?.kind === "web") return from.client;
  return from ? `deinem Assistenten (${connectionName(from)})` : "deinem Assistenten";
}
/** The same at the start of a sentence. */
export const assistantOf = (from: BoardSender): string => (from?.kind === "web" ? from.client : "Dein Assistent");

/** What the assistant may do with a page once the student takes it; a page that records nothing has nothing to read. */
export const mayText = (board: Board, from: BoardSender): string =>
  board.logs.length > 0
    ? `${assistantOf(from)} kann dann lesen, was du hier einträgst, Einträge ergänzen und die Seite ändern.`
    : `${assistantOf(from)} kann dann lesen, was du hier abhakst, und die Seite ändern.`;

/** An entry in one line, its choice first as the row's title: "Kniebeuge" and "80 kg · 8 Wiederholungen". */
export function entryText(log: BoardLog, entry: BoardEntry): { title: string; meta: string } {
  const parts = log.fields.flatMap((field) => {
    const value = entry.values[field.id];
    if (value === undefined) return [];
    if (typeof value === "string") return [{ lead: true, text: value }];
    return [{ lead: false, text: field.unit ? amount(value, field.unit) : `${amount(value)} ${field.label}` }];
  });
  const lead = parts.find((part) => part.lead) ?? parts[0];
  return {
    title: lead?.text ?? log.title,
    meta: joinParts(...parts.filter((part) => part !== lead).map((part) => part.text)),
  };
}

const PER: Readonly<Record<Bucket, string>> = { day: "Pro Tag", week: "Pro Woche", month: "Pro Monat" };
export const perBucket = (by: Bucket) => PER[by];

/** "Mo"-less names of a bucket: "11.11.", "Woche ab 11.11.", "November 2026". */
export function bucketName(by: Bucket, start: IsoDate): string {
  if (by === "day") return dayMonth(start);
  if (by === "week") return `Woche ab ${dayMonth(start)}`;
  return monthYear(Number(start.slice(0, 4)), Number(start.slice(5, 7)));
}

export function chartValue(board: Board, chart: ChartBlock, value: number | null): string {
  if (value === null) return "nichts eingetragen";
  if (chart.fold === "count") return count(value, "Eintrag", "Einträge");
  if (chart.fold === "days") return count(value, "Tag", "Tage");
  return amount(value, unitOf(boardLog(board, chart.log), chart.field));
}

export const pointText = (board: Board, chart: ChartBlock, point: ChartPoint) =>
  `${bucketName(chart.by, point.start)}: ${chartValue(board, chart, point.value)}`;
