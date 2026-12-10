/**
 * Semester names as the university writes them: `WS 2026/27` (1 October to 31 March) and `SS 2027` (1 April to 30 September),
 * the Baden-Württemberg semester periods. The one place that turns dates into semesters and back.
 */
import { isoFromParts, type IsoDate } from "../../time/isoDate";
import type { Term } from "../rules/types";

export type SemesterName = string;

export interface SemesterId {
  term: Term;
  /** The calendar year the semester starts in. */
  year: number;
}

const WINTER = /^WS (\d{4})\/(\d{2})$/;
const SUMMER = /^SS (\d{4})$/;

export function parseSemesterName(name: string): SemesterId | null {
  const winter = WINTER.exec(name);
  if (winter) {
    const year = Number(winter[1]);
    return Number(winter[2]) === (year + 1) % 100 ? { term: "winter", year } : null;
  }
  const summer = SUMMER.exec(name);
  return summer ? { term: "summer", year: Number(summer[1]) } : null;
}

export function isSemesterName(value: unknown): value is SemesterName {
  return typeof value === "string" && parseSemesterName(value) !== null;
}

export function formatSemesterName(id: SemesterId): SemesterName {
  return id.term === "summer" ? `SS ${id.year}` : `WS ${id.year}/${String((id.year + 1) % 100).padStart(2, "0")}`;
}

/** Malformed names are a programming error here: callers validate at the boundary. */
function idOf(name: SemesterName): SemesterId {
  const id = parseSemesterName(name);
  if (!id) throw new Error(`Not a semester name: ${name}`);
  return id;
}

/** Position on one axis: consecutive semesters differ by 1. */
function semesterIndex(name: SemesterName): number {
  const id = idOf(name);
  return id.year * 2 + (id.term === "winter" ? 1 : 0);
}

function semesterAt(index: number): SemesterName {
  return formatSemesterName({ term: index % 2 === 1 ? "winter" : "summer", year: Math.floor(index / 2) });
}

export function nextSemester(name: SemesterName, steps = 1): SemesterName {
  return semesterAt(semesterIndex(name) + steps);
}

export function compareSemesters(a: SemesterName, b: SemesterName): number {
  return semesterIndex(a) - semesterIndex(b);
}

export function semesterOfDate(date: IsoDate): SemesterName {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  if (month >= 4 && month <= 9) return `SS ${year}`;
  return formatSemesterName({ term: "winter", year: month >= 10 ? year : year - 1 });
}

/** The semester period (not the lecture period). */
export function semesterBounds(name: SemesterName): { start: IsoDate; end: IsoDate } {
  const { term, year } = idOf(name);
  return term === "summer"
    ? { start: isoFromParts(year, 4, 1), end: isoFromParts(year, 9, 30) }
    : { start: isoFromParts(year, 10, 1), end: isoFromParts(year + 1, 3, 31) };
}
