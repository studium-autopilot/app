/**
 * Alma's page "Belegungen" (Mein Studium → Belegungen und Prüfungsanmeldungen): what the student registered for in the semester
 * the page shows. A course that Alma's timetable lists but this page doesn't is only bookmarked ("vorgemerkt").
 *
 * Measured on two real pages: the empty list (09.11.2026) and one with an exam registration (07.12.2026, anonymised as
 * `fixtures/alma/enrollments-exam.html`). Each registration is a unit (`div.datatable`) whose caption reads "Prüfung: <code>
 * <title>", with one row per sitting: its days, each with its "Prüfungsform:", "Ihr aktueller Status:" and "Semester der
 * Leistung:". A unit of another kind (a course, not seen yet) or an exam unit whose rows lack the status is kept as an `other`
 * entry under its caption: never dropped, never guessed into an exam's state. A table outside the units makes the page `unknown`,
 * so the app never shows a state it guessed.
 */
import {
  formatSemesterName,
  isIsoDate,
  isSemesterName,
  moduleCodeInText,
  type IsoDate,
  type ModuleCode,
  type SemesterName,
} from "@studium-autopilot/core";
import { byId, closest, findAll, findFirst, hasAttr, hasClass, textOf } from "../html/query";
import { readFailed, readOk, type Read } from "../html/read";
import type { ElementNode } from "../html/tree";
import { almaPageKind, almaSignature } from "./pages";

/** "zugelassen" (admitted) and "angemeldet" (registered, not admitted yet) are registrations; any other word is `other`. */
export type AlmaExamStatus = "admitted" | "registered" | "other";

/** One exam registration: a row of a unit captioned "Prüfung: …". */
export interface AlmaExamEntry {
  /** The caption after "Prüfung:", as Alma writes it ("B180-1 Jahresabschluss"). */
  title: string;
  /** The first module code in the title; null when it holds none. */
  moduleCode: ModuleCode | null;
  status: AlmaExamStatus;
  /** Alma's word for the status ("zugelassen"), for the app to show where it is `other`. */
  statusText: string;
  /** "Semester der Leistung" ("WiSe 2026" → "WS 2026/27"); null when the row names none the app knows. */
  semester: SemesterName | null;
  /** The days the row lists, in its order; empty when it lists none. */
  dates: IsoDate[];
  /** Alma's form of the exam on those days ("Klausur"), where the row names a single one. */
  form?: string;
}

/** A unit the app doesn't model (a course, an unknown kind), by its caption. */
export interface AlmaOtherEntry {
  title: string;
}

export type AlmaEnrollments =
  /** Nothing registered in that semester. */
  | { kind: "none"; semester: SemesterName | null }
  | { kind: "entries"; semester: SemesterName | null; exams: AlmaExamEntry[]; others: AlmaOtherEntry[] };

const RESULT = "studentOverviewForm:enrollmentsDiv:termEnrollmentDiv:termResult";
const TERM = "studentOverviewForm:enrollmentsDiv:termSelector:termPeriodDropDownList_input";
const NOTHING = "Sie haben bisher keine Veranstaltungen belegt und keine Prüfungen angemeldet.";
const EXAM = /^Prüfung:\s*(.+)$/;
const STATUS_LABEL = "Ihr aktueller Status:";
const FORM_LABEL = /^Prüfungsform:\s*(.+)$/;
const SEMESTER_LABEL = "Semester der Leistung:";
const DAY = /(?<![\d.])(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?![\d.])/g;

const isUnit = (e: ElementNode) => e.name === "div" && hasClass(e, "datatable");

export function readEnrollments(root: ElementNode): Read<AlmaEnrollments> {
  const kind = almaPageKind(root);
  const result = byId(root, RESULT);
  const tables = result ? findAll(result, (e) => e.name === "table") : [];
  const signature = `${almaSignature(root)};result=${result ? 1 : 0};tables=${tables.length ? 1 : 0}`;
  if (kind === "login") return readFailed("login", signature);
  if (kind !== "logged-in" || !result) return readFailed("unknown", signature);
  const semester = pageSemester(root);
  const units = findAll(result, (e) => isUnit(e) && !closest(e, isUnit));
  if (!units.length) {
    if (tables.length || !textOf(result).includes(NOTHING)) return readFailed("unknown", `${signature};entries`);
    return readOk({ kind: "none", semester }, signature);
  }
  if (tables.some((table) => !closest(table, isUnit)) || textOf(result).includes(NOTHING)) {
    return readFailed("unknown", `${signature};entries;units=${units.length}`);
  }
  const exams: AlmaExamEntry[] = [];
  const others: AlmaOtherEntry[] = [];
  for (const unit of units) {
    const read = readUnit(unit);
    if (read.kind === "exam") exams.push(...read.entries);
    else others.push({ title: read.title });
  }
  return readOk(
    { kind: "entries", semester, exams, others },
    `${signature};units=${units.length};exams=${exams.length};others=${others.length}`,
  );
}

function readUnit(unit: ElementNode): { kind: "exam"; entries: AlmaExamEntry[] } | { kind: "other"; title: string } {
  const caption = textOf(findFirst(unit, (e) => e.name === "h2" && hasClass(e, "table_caption")));
  const exam = EXAM.exec(caption);
  const rows = findAll(unit, (e) => e.name === "tr" && e.parent?.name === "tbody");
  if (!exam?.[1] || !rows.length) return { kind: "other", title: caption };
  const title = exam[1];
  const entries: AlmaExamEntry[] = [];
  for (const row of rows) {
    const statusText = labelled(row, STATUS_LABEL);
    if (!statusText) return { kind: "other", title: caption };
    const cell = findFirst(row, (e) => e.name === "td");
    const form = cell && formIn(cell);
    entries.push({
      title,
      moduleCode: moduleCodeInText(title),
      status: statusText === "zugelassen" ? "admitted" : statusText === "angemeldet" ? "registered" : "other",
      statusText,
      semester: rowSemester(labelled(row, SEMESTER_LABEL)),
      dates: cell ? daysIn(textOf(cell)) : [],
      ...(form ? { form } : {}),
    });
  }
  return { kind: "exam", entries };
}

/** The bold value after a label: the label is the element's own text, the value its first `span.textBold`. */
function labelled(row: ElementNode, label: string): string {
  const owner = findFirst(row, (e) => e.children.some((child) => child.type === "text" && child.text.includes(label)));
  return owner ? textOf(findFirst(owner, (e) => e.name === "span" && hasClass(e, "textBold"))) : "";
}

/** "Prüfungsform: Klausur" under each day; null where the row names none, or several. */
function formIn(cell: ElementNode): string | null {
  const forms = findAll(cell, (e) => e.name === "div").flatMap((e) => FORM_LABEL.exec(textOf(e))?.[1] ?? []);
  const [form, ...others] = new Set(forms);
  return form !== undefined && !others.length ? form : null;
}

/** "Do 14.03.27", "14.03.2027" → "2027-03-14"; days that don't exist are left out. */
function daysIn(text: string): IsoDate[] {
  const days: IsoDate[] = [];
  for (const match of text.matchAll(DAY)) {
    const [, day = "", month = "", year = ""] = match;
    const iso = `${year.length === 2 ? `20${year}` : year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
    if (isIsoDate(iso)) days.push(iso);
  }
  return days;
}

/** "WiSe 2026" → "WS 2026/27", "SoSe 2027" → "SS 2027". */
function rowSemester(text: string): SemesterName | null {
  const match = /^(WiSe|SoSe) (\d{4})$/.exec(text);
  return match ? formatSemesterName({ term: match[1] === "WiSe" ? "winter" : "summer", year: Number(match[2]) }) : null;
}

function pageSemester(root: ElementNode): SemesterName | null {
  const term = byId(root, TERM);
  const chosen = term ? findFirst(term, (e) => e.name === "option" && hasAttr(e, "selected")) : null;
  return chosen ? semesterName(textOf(chosen).trim()) : null;
}

/** "Wintersemester 2026/27" → "WS 2026/27", "Sommersemester 2027" → "SS 2027". */
function semesterName(text: string): SemesterName | null {
  const name = text.replace(/^Wintersemester /, "WS ").replace(/^Sommersemester /, "SS ");
  return isSemesterName(name) ? name : null;
}
