/**
 * Prüfungen' registration checklist (audit 05.12.: "Anmeldung isn't prominent"): while an exam period's registration window is
 * coming up or open, the student's modules of that sitting, each with whether they said they registered in Alma. The exams the
 * period lists, one before it whose window is the period's or a chair's own that hasn't closed (B441 closing 12.01., six days
 * before the general one, was in no count; E364 closes four days after it), and the modules still waiting for a date: the
 * Haupttermin's undated ones (a Hausarbeit is registered in Alma too), the Nachholtermin's failed or chosen ones (`OverviewPeriod.due`). A module counts once. The switch is the exam
 * page's (`almaRegistration`), so the same module is offered and changed the same way there and here. Where Alma's page
 * "Belegungen" lists the registration (`almaExamState`), the item is on whatever the switch says.
 */
import {
  semesterOfDate,
  stateOf,
  type Exam,
  type ExamOverview,
  type ExamSitting,
  type IsoDate,
  type ModuleCode,
  type OverviewPeriod,
  type ProgrammeCatalog,
  type Registration,
  type StudyData,
} from "@studium-autopilot/core";
import type { EnrollmentCheck } from "../../state/connections";
import { almaExamState, examTarget, undatedModules, type AlmaExamState } from "./almaEnrollments";
import { almaRegistration, isRegisteredFor, mainExamAhead } from "./almaRegistration";

export interface ChecklistItem {
  code: ModuleCode;
  /** The exam the item registers for; null while it has no date. */
  exam: Exam | null;
  /** Without an exam: its date is still to follow. False for a Hausarbeit or portfolio, registered in the same window. */
  dateToFollow: boolean;
  sitting: ExamSitting;
  /** Registered for this sitting: the student said so, or Alma's page lists it. */
  on: boolean;
  /** What Alma's page says about it; null where it says nothing. */
  alma: AlmaExamState | null;
  /** For `withdrawPatch`: the module's Haupttermin exam is still ahead. */
  mainExamAhead: boolean;
  /** The exam's own window where it isn't the period's (a chair's exam, B441 closing 12.01.). */
  ownWindow: Registration | null;
}

export interface RegistrationChecklist {
  entry: OverviewPeriod;
  window: Registration;
  items: readonly ChecklistItem[];
}

/** The window an item is registered in: its own, else the period's. */
export const itemWindow = (item: ChecklistItem, checklist: RegistrationChecklist): Registration =>
  item.ownWindow ?? checklist.window;

/** Exams still to register that close on one day: "4 Prüfungen nicht angemeldet · noch 4 Tage" (`openRegistrationAction`). */
export interface OpenRegistration {
  window: Registration;
  unregistered: number;
}

/**
 * The exams not registered whose window is open, by closing day, the next to close first (one without an end last): one count
 * over windows that close on different days would name a day too late for some of them. The one count of Prüfungen's head and of
 * Heute's line.
 */
export function openRegistrations(checklist: RegistrationChecklist): OpenRegistration[] {
  const byDay = new Map<IsoDate, OpenRegistration>();
  for (const item of checklist.items) {
    const window = itemWindow(item, checklist);
    if (item.on || window.phase !== "open") continue;
    const day = window.closes ?? NO_END;
    byDay.set(day, { window, unregistered: (byDay.get(day)?.unregistered ?? 0) + 1 });
  }
  return [...byDay].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, open]) => open);
}
const NO_END: IsoDate = "9999-12-31";

/** What Prüfungen's head names: the open window next to close, else the next to open; each with the exams registered in it alone. */
export function nextRegistration(checklist: RegistrationChecklist): OpenRegistration | null {
  const [open] = openRegistrations(checklist);
  if (open) return open;
  const opens = (window: Registration) => window.from ?? window.event.start;
  const coming = checklist.items
    .filter((item) => !item.on)
    .map((item) => itemWindow(item, checklist))
    .filter((window) => window.phase === "upcoming")
    .sort((a, b) => (opens(a) < opens(b) ? -1 : 1));
  const [window] = coming;
  return window ? { window, unregistered: coming.filter((w) => w === window).length } : null;
}

/**
 * The first period whose window is coming up or open; once every one has closed, the last, for the exams whose own window hasn't.
 */
export function registrationChecklist(
  study: StudyData,
  overview: ExamOverview,
  today: IsoDate,
  enrollments: EnrollmentCheck | null,
): RegistrationChecklist | null {
  const closed = (entry: OverviewPeriod) => entry.registration?.phase === "closed";
  const running = overview.periods.filter((entry) => !closed(entry));
  const { withoutDate } = undatedModules(overview, enrollments, study.catalog, today);
  for (const entry of [...running, ...overview.periods.filter(closed).reverse()]) {
    const window = entry.registration;
    if (!window) continue;
    const items = checklistItems(study, overview, entry, window, today)
      .filter((item) => !closed(entry) || (item.ownWindow !== null && item.ownWindow.phase !== "closed"))
      .map((item) => withAlma(item, overview, entry, enrollments, study.catalog))
      .map((item) => ({
        ...item,
        dateToFollow: item.dateToFollow && !withoutDate.includes(item.code),
      }));
    if (items.length) return { entry, window, items };
  }
  return null;
}

/** An exam is matched as its row on Prüfungen is (`examTarget`): by its day or its own period's, one outside them by its day. */
function withAlma(
  item: ChecklistItem,
  overview: ExamOverview,
  entry: OverviewPeriod,
  enrollments: EnrollmentCheck | null,
  catalog: ProgrammeCatalog,
): ChecklistItem {
  const { code, exam } = item;
  const target = exam
    ? examTarget(exam, overview.periods.find((p) => p.exams.includes(exam))?.period ?? null)
    : { code, semester: entry.period.semester, date: null, period: entry.period };
  const alma = target && almaExamState(target, enrollments, catalog);
  return { ...item, alma, on: item.on || alma?.kind === "registered" };
}

function checklistItems(
  study: StudyData,
  overview: ExamOverview,
  entry: OverviewPeriod,
  window: Registration,
  today: IsoDate,
): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  const seen = new Set<ModuleCode>();
  const earlier = overview.periods.slice(0, overview.periods.indexOf(entry)).flatMap((p) => p.exams);
  const before = [...overview.outsidePeriods, ...earlier].filter((exam) => {
    const its = overview.registrationOf[exam.event.id];
    return its === window || (its !== undefined && its.phase !== "closed");
  });
  for (const exam of [...before, ...entry.exams]) {
    const registration = almaRegistration(exam.event, study, today);
    if (!registration || seen.has(registration.code)) continue;
    seen.add(registration.code);
    const own = overview.registrationOf[exam.event.id] ?? null;
    items.push({
      code: registration.code,
      exam,
      dateToFollow: false,
      sitting: registration.sitting,
      on: registration.on,
      alma: null,
      mainExamAhead: registration.mainExamAhead,
      ownWindow: own !== window ? own : null,
    });
  }
  const { sitting, semester } = entry.period;
  // The undated are this semester's modules: its Haupttermin's, never a later semester's.
  const undated = sitting === "resit" ? entry.due : semester === semesterOfDate(today) ? overview.undated : [];
  for (const code of undated) {
    if (seen.has(code)) continue;
    seen.add(code);
    const on = isRegisteredFor(stateOf(study.modules, code), sitting);
    items.push({
      code,
      exam: null,
      dateToFollow: true,
      sitting,
      on,
      alma: null,
      mainExamAhead: mainExamAhead(study, code, today),
      ownWindow: null,
    });
  }
  return items;
}
