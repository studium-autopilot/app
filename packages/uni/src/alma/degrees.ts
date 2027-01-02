/**
 * Alma's page "Studienservice", tab "Meine Studiengänge": the student's degrees with each subject's regulations and Fachsemester.
 *
 * Measured on one real account (29.12.2026, a Bachelor of one subject; `fixtures/alma/degrees.html` is invented after it). The
 * page opens on whichever tab Alma picks, so the tab may take one more request: the page's own form, sent with its hidden fields
 * and the tab's button, which only switches the view. Each degree is a block `…:fieldsetDegreeProgram_<n>` with a heading and a
 * table whose cells are known by the end of their id. A subject outside a block or without a name makes the page `unknown`.
 *
 * The page also carries the student's name, matriculation number, birth data and nationality. The reader takes the heading and
 * the four cells and nothing else: no other value leaves this file, neither in a result nor in a signature.
 */
import { cleanLine, truncate, type RecordedDegree, type RecordedSubject } from "@studium-autopilot/core";
import { ALMA_HOST, ALMA_PATHS } from "../config";
import { readForms } from "../html/forms";
import { attr, byId, closest, findAll, findFirst, textOf } from "../html/query";
import { readFailed, readOk, type Read } from "../html/read";
import type { ElementNode } from "../html/tree";
import { isAllowedUrl, parseUrl, type FormField } from "../http/url";
import { almaPageKind, almaSignature } from "./pages";

const FORM = "studyserviceForm";
const TAB_BUTTON = `${FORM}:stgStudent_TabBtn`;
const PAGE_PATH = parseUrl(`https://${ALMA_HOST}${ALMA_PATHS.studyService}`)?.path;
const BLOCK = /fieldsetDegreeProgram_\d+$/;
const CELL = {
  name: "subjectOutputtext",
  mark: "subjectIndicatorOutputtext",
  po: "examinationVersionOutputtext",
  semester: "studysemesterOutputtext",
} as const;
/** Longer than any programme's name; a cell that holds more isn't what the app takes it for. */
const MAX_TEXT = 200;

const isBlock = (e: ElementNode) => BLOCK.test(attr(e, "id"));
const isCell = (end: string) => (e: ElementNode) => attr(e, "id").endsWith(end);
const isHeading = (e: ElementNode) => /^h[1-6]$/.test(e.name) || e.name === "legend";
const line = (e: ElementNode | null) => truncate(cleanLine(textOf(e)), MAX_TEXT);

/** Whether the page shows the tab: Alma sends a tab's content only while it is the open one. */
export function showsDegrees(root: ElementNode): boolean {
  return findFirst(root, isBlock) !== null;
}

/**
 * The request that opens the tab: the page's form with its hidden fields and the tab's button, as the button sends it. Null when
 * the page has no such button or its form would go anywhere but to this page.
 */
export function degreesTabRequest(root: ElementNode, url: string): { url: string; form: FormField[] } | null {
  const button = byId(root, TAB_BUTTON);
  const element = button && closest(button, (e) => e.name === "form");
  const name = attr(button, "name");
  if (!element || attr(element, "id") !== FORM || !name) return null;
  const form = readForms(root, url).find((candidate) => candidate.id === FORM && candidate.names.includes(name));
  const target = form && parseUrl(form.action);
  if (!target || form.method !== "POST" || !isAllowedUrl(form.action, [ALMA_HOST]) || target.path !== PAGE_PATH)
    return null;
  const hidden = new Set(
    findAll(element, (e) => e.name === "input" && attr(e, "type").toLowerCase() === "hidden").map((e) =>
      attr(e, "name"),
    ),
  );
  return {
    url: `https://${ALMA_HOST}${target.path}${target.query}`,
    form: [...form.fields.filter(([field]) => hidden.has(field)), [name, ""]],
  };
}

export function readDegrees(root: ElementNode): Read<RecordedDegree[]> {
  const kind = almaPageKind(root);
  const blocks = findAll(root, (e) => isBlock(e) && !closest(e, isBlock));
  const names = findAll(root, isCell(CELL.name));
  const signature = `${almaSignature(root)};degrees=${blocks.length};subjects=${names.length}`;
  if (kind === "login") return readFailed("login", signature);
  if (kind !== "logged-in" || !names.length || names.some((cell) => !closest(cell, isBlock)))
    return readFailed("unknown", signature);
  const degrees = blocks.map((block): RecordedDegree => ({
    heading: line(findFirst(block, isHeading)),
    subjects: findAll(block, isCell(CELL.name)).map(subjectOf),
  }));
  const whole = degrees.every((degree) => degree.subjects.length && degree.subjects.every((subject) => subject.name));
  return whole ? readOk(degrees, signature) : readFailed("unknown", `${signature};empty`);
}

function subjectOf(cell: ElementNode): RecordedSubject {
  const row = closest(cell, (e) => e.name === "tr");
  const text = (end: string) => (row ? line(findFirst(row, isCell(end))) : "");
  return {
    name: line(cell),
    mark: text(CELL.mark),
    poYear: numberIn(/\b(\d{4})$/, text(CELL.po)),
    semester: numberIn(/^([1-9]\d?)(?:,0)?$/, text(CELL.semester)),
  };
}

/** "Prüfungsordnungsversion 2023" → 2023, "3,0" → 3; null for anything else. */
function numberIn(pattern: RegExp, text: string): number | null {
  const found = pattern.exec(text)?.[1];
  return found === undefined ? null : Number(found);
}
