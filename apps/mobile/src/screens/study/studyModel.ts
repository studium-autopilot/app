/** The module list of Studium (which modules show, by Teil or as the Studienverlauf, the search) and the module page's agenda. Pure, on core's study rules. */
import {
  addDays,
  assignment,
  compareSemesters,
  entriesBetween,
  inPlan,
  isDone,
  lastDay,
  moduleProcedureOf,
  placement,
  sameSlot,
  stateOf,
  studyTimeline,
  titleKey,
  trackRules,
  unitOf,
  visibleEvents,
  type CourseSeries,
  type EventData,
  type IsoDate,
  type Milestone,
  type ModuleCode,
  type ModuleFacts,
  type ModuleState,
  type ModuleStatus,
  type OrientationRule,
  type OrientationStatus,
  type ProgrammeCatalog,
  type ProgressSemester,
  type SemesterName,
  type Session,
  type StudyData,
  type StudyEvent,
  type StudyProgress,
  type StudyTimeline,
  type Timetable,
} from "@studium-autopilot/core";
import { MODULE_STATUS_LABEL, MODULE_STATUS_TONE, OUTSIDE_BLOCKS, type Tone } from "../../ui/text";
import { planElsewhere } from "../model/planElsewhere";
import { milestoneSemester } from "./journeyModel";
import { runsUntil } from "./runningModules";

export interface ModuleItem {
  module: ModuleFacts;
  state: ModuleState | undefined;
  semester: SemesterName | null;
  /** In a semester's list: the last study semester of a Leistung that runs on past it, and counts only there. */
  until?: number;
}

export interface ModuleGroup {
  key: string;
  label: string;
  items: ModuleItem[];
}

function itemOf(study: StudyData, timeline: StudyTimeline, module: ModuleFacts): ModuleItem {
  const state = stateOf(study.modules, module.code);
  return {
    module,
    state,
    semester: placement(study.catalog, timeline, module, state, study.profile.track)?.semester ?? null,
  };
}

/** Modules in the plan plus everything the student touched (any state row). */
export function moduleItems(study: StudyData, timeline: StudyTimeline): ModuleItem[] {
  return study.catalog.modules
    .filter((module) => module.countsTowardDegree || stateOf(study.modules, module.code))
    .filter(
      (module) =>
        inPlan(study.catalog, module, stateOf(study.modules, module.code), study.profile.track) ||
        stateOf(study.modules, module.code),
    )
    .map((module) => itemOf(study, timeline, module));
}

/**
 * The Orientierungsprüfung as slots of its smallest module (EcoBA: 24 ECTS = four 6-ECTS slots): each passed module fills as
 * many as its ECTS make, named by its code; the rest stay empty. Null where the track has none. `rule`: one part's own, in a
 * degree made of parts. Leistungen fill no more slots than the rule counts (three Klausuren without the Grundlagenfach: two).
 */
export function orientationSlots(
  study: StudyData,
  { passed, ects }: Pick<OrientationStatus, "passed" | "ects">,
  rule: OrientationRule | undefined = trackRules(study.catalog, study.profile.track).orientation,
): (ModuleCode | null)[] | null {
  if (!rule) return null;
  const sizes = rule.modules
    .map((code) => study.catalog.modules.find((m) => m.code === code)?.ects ?? 0)
    .filter((n) => n > 0);
  const slot = sizes.length ? Math.min(...sizes) : rule.requiredEcts;
  const count = Math.max(1, Math.ceil(rule.requiredEcts / slot));
  const filled = passed.flatMap((code) => {
    const size = study.catalog.modules.find((m) => m.code === code)?.ects ?? slot;
    return Array.from({ length: Math.max(1, Math.round(size / slot)) }, () => code);
  });
  const most = unitOf(study.catalog) === "ects" ? count : Math.floor(ects / slot);
  return Array.from({ length: count }, (_, i) => (i < most ? (filled[i] ?? null) : null));
}

/**
 * The pills of a module row: "wählbar" for a module one may add; otherwise its status (none while open) and "Zusatzleistung",
 * since "Nach Teil" lists such a module under the block it would count in, though it counts in none.
 */
export function rowPills(item: ModuleItem, choosable = false): { label: string; tone: Tone }[] {
  if (choosable) return [{ label: "wählbar", tone: "info" }];
  const status = item.state?.status ?? "open";
  return [
    ...(status === "open" ? [] : [{ label: MODULE_STATUS_LABEL[status], tone: MODULE_STATUS_TONE[status] }]),
    ...(item.state?.additional ? [{ label: "Zusatzleistung", tone: "neutral" as const }] : []),
  ];
}

/** Every catalog module whose code, title, English title or short name holds each word of the query, the plan's or not. */
export function searchModules(study: StudyData, timeline: StudyTimeline, query: string): ModuleItem[] {
  const words = titleKey(query).split(" ").filter(Boolean);
  if (!words.length) return [];
  return study.catalog.modules
    .filter((module) => {
      const key = titleKey([module.code, module.title, module.titleEn, module.short ?? ""].join(" "));
      return words.every((word) => key.includes(word));
    })
    .map((module) => itemOf(study, timeline, module));
}

/**
 * "Nach Teil": the blocks of the student's track in the regulations' order and names, each with the modules that count there,
 * or would once planned (a Zusatzleistung under the block it would count in); modules no block takes last.
 */
export function byBlock(study: StudyData, items: readonly ModuleItem[]): ModuleGroup[] {
  const { catalog, profile } = study;
  const blockOf = (item: ModuleItem) => {
    const { additional: _additional, ...state } = item.state ?? { code: item.module.code, status: "open" as const };
    const planned = { ...state, status: state.status === "open" ? ("planned" as const) : state.status };
    return assignment(catalog, item.module, planned, profile.track)?.block.id ?? null;
  };
  const byCode = (a: ModuleItem, b: ModuleItem) => (a.module.code < b.module.code ? -1 : 1);
  const groups = trackRules(catalog, profile.track).blocks.map((block): ModuleGroup => ({
    key: block.id,
    label: block.name,
    items: items.filter((i) => blockOf(i) === block.id).sort(byCode),
  }));
  const outside = {
    key: "outside",
    label: OUTSIDE_BLOCKS,
    items: items.filter((i) => blockOf(i) === null).sort(byCode),
  };
  return [...groups, outside].filter((g) => g.items.length);
}

export interface SemesterGroup {
  key: string;
  /** Null for "Ohne Semester": planned modules without a semester (focus modules until the student picks one). */
  semester: ProgressSemester | null;
  items: ModuleItem[];
  /** Listed modules outside the plan recommended here (with the track open, also the track-dependent ones). */
  choosable: ModuleItem[];
  milestones: Milestone[];
}

/**
 * "Nach Semester", the Studienverlauf: each semester of the study time with the listed modules placed there, the modules one
 * may choose there and the milestones the path draws in it (`milestoneSemester`); empty future semesters drop out. Then the
 * modules without a semester.
 */
export function semesterGroups(
  study: StudyData,
  progress: StudyProgress,
  items: readonly ModuleItem[],
): SemesterGroup[] {
  const listed = new Set(items.map((i) => i.module.code));
  const groups = progress.semesters.map((semester): SemesterGroup => {
    const name = semester.entry.semester.name;
    const outside = [...semester.choosable, ...semester.modules.filter((m) => !m.inPlan).map((m) => m.code)].filter(
      (code) => !listed.has(code),
    );
    // A Staatsexamen's plan names lectures that count for no Leistung: listed after the semester's Leistungen.
    const lectures = trackRules(study.catalog, study.profile.track).modelPlan.flatMap((entry) =>
      entry.kind === "module" && entry.ects === 0 && entry.studySemester === semester.entry.studySemester
        ? [entry.code]
        : [],
    );
    // As the grid has them: a module the model plan spreads (SQ100) belongs to both of its semesters.
    const here = new Set(semester.modules.map((m) => m.code));
    return {
      key: name,
      semester,
      items: [
        ...items
          .filter((i) => here.has(i.module.code))
          .map((i) => {
            const placed = semester.modules.find((m) => m.code === i.module.code);
            const until = placed && runsUntil(study, placed);
            return until === undefined ? i : { ...i, until };
          }),
        // One set back to "offen" has a state but no semester of its own: it stays where the plan has it.
        ...items.filter((i) => i.semester === null && lectures.includes(i.module.code)),
        ...study.catalog.modules
          .filter((m) => lectures.includes(m.code) && !listed.has(m.code))
          .map((module) => itemOf(study, progress.timeline, module)),
      ],
      choosable: study.catalog.modules
        .filter((m) => outside.includes(m.code))
        .map((module) => itemOf(study, progress.timeline, module)),
      milestones: progress.milestones.filter((m) => milestoneSemester(progress, m) === name),
    };
  });
  const shown = groups.filter(
    (g) => g.semester?.when !== "future" || g.items.length || g.milestones.length || g.choosable.length,
  );
  const placed = new Set(groups.flatMap((g) => g.items.map((i) => i.module.code)));
  const open = items.filter((i) => i.semester === null && !placed.has(i.module.code));
  return open.length ? [...shown, { key: "none", semester: null, items: open, choosable: [], milestones: [] }] : shown;
}

/** The semester Studium lists at its top: the running one, else the first of the study time. */
export function homeSemester(progress: StudyProgress): ProgressSemester | undefined {
  return progress.semesters.find((s) => s.when === "current") ?? progress.semesters[0];
}

export function timelineOf(study: StudyData, today: IsoDate): StudyTimeline {
  return studyTimeline(
    study.profile,
    study.calendar,
    today,
    trackRules(study.catalog, study.profile.track).regularStudySemesters,
  );
}

/** Where no exam rules say how many attempts a module has: three, as most general parts allow. */
const DEFAULT_ATTEMPTS = 3;

const isStateExam = (catalog: ProgrammeCatalog, code: ModuleCode): boolean =>
  Object.values(catalog.rules).some((rules) => rules.stateExams?.some((exam) => exam.module === code));

/** Whether "Nachholtermin" is a choice: not for a state exam, nor where the faculty's days are in its own portal. Chosen, it hid the days. */
export const hasResitChoice = (catalog: ProgrammeCatalog, module: ModuleFacts): boolean =>
  hasExam(catalog, module) && !isStateExam(catalog, module.code) && !planElsewhere(catalog).exams;

/**
 * The attempts the module page's "Versuch" offers: up to the module's own part's limit (two under the AT B.A. Computerlinguistik),
 * and one stored beyond it as well, so the row still shows it. Where the limit isn't one number, the most any exam allows
 * (`attemptsAtMost`), except for a state exam, which the Landesprüfungsamt lets nobody take more than three times. Where the rules
 * set no limit for every exam (the law faculty's Übungen), always one more than is stored.
 */
export function attemptChoices(catalog: ProgrammeCatalog, code: ModuleCode, stored: number | undefined): string[] {
  const used = stored ?? 1;
  const retake = moduleProcedureOf(catalog, code)?.retake;
  const limit = isStateExam(catalog, code) ? DEFAULT_ATTEMPTS : (retake?.maxAttempts ?? retake?.attemptsAtMost);
  const max =
    retake && limit === undefined ? Math.max(DEFAULT_ATTEMPTS, used + 1) : Math.max(limit ?? DEFAULT_ATTEMPTS, used);
  return Array.from({ length: max }, (_, index) => String(index + 1));
}

export function isThesis(catalog: ProgrammeCatalog, code: ModuleCode): boolean {
  return Object.values(catalog.rules).some((rules) => rules.thesis === code);
}

/**
 * Modules that end in an exam with a date and a sitting; the thesis and a module standing for courses (SQ100) are assessed
 * otherwise, courses outside the regulations (the preparatory course) not at all.
 */
export function hasExam(catalog: ProgrammeCatalog, module: ModuleFacts): boolean {
  const standsForCourses = Object.values(catalog.rules).some((rules) =>
    rules.blocks.some(({ pool }) => pool.kind === "own" && pool.module === module.code),
  );
  return module.countsTowardDegree && !standsForCourses && !isThesis(catalog, module.code);
}

/**
 * What choosing a status writes. A failed module taken up again is on its next attempt, as registering its exam on Prüfungen has it
 * (`registerPatch`): else nothing says any more that one is used, and a last day counted from it moves back. "Offen" right after
 * "nicht bestanden" (`justFailed`: chosen on this visit) only undoes that tap.
 */
export function statusPatch(
  catalog: ProgrammeCatalog,
  module: ModuleFacts,
  state: ModuleState | undefined,
  next: ModuleStatus,
  justFailed: boolean,
): Partial<Omit<ModuleState, "code">> {
  const again = state?.status === "failed" && !isDone(next) && !(justFailed && next === "open");
  if (!again || !(hasExam(catalog, module) || isThesis(catalog, module.code))) return { status: next };
  const attempt = state.attempt ?? 1;
  return { status: next, attempt: Math.min(attempt + 1, attemptChoices(catalog, module.code, attempt).length) };
}

/**
 * What the module page's Prüfung cell says: the module's exam with its distance ("next": the coming one, or the last one written
 * while the module is open), the one taken once the module is passed ("taken"; `examOf` then gives only an exam on or before
 * today), "Termin folgt" while one is still expected ("pending"), or nothing. A passed module without a known date has no cell:
 * "Termin folgt" beside "bestanden" contradicted it (review o3, B110). A recognised module was never sat here, so none either.
 */
export function examFact(
  exam: { date: IsoDate } | null,
  status: ModuleStatus,
  examExpected: boolean,
): "next" | "taken" | "pending" | null {
  if (status === "recognised") return null;
  if (isDone(status)) return exam ? "taken" : null;
  if (exam) return "next";
  return examExpected ? "pending" : null;
}

/** A session's `ilias`: the title of the ILIAS calendar's session at its slot, which its row stands for ("Session 6: …"). */
export type AgendaItem =
  | { kind: "session"; series: CourseSeries; session: Session; ilias?: string }
  | { kind: "event"; event: StudyEvent };

/**
 * "Als Nächstes" on a module page: its next three sessions (within three weeks, cancelled ones left out) and dates, in time
 * order. Exams have their own row on the page. A module the student passed or had recognised has no teaching any more: its
 * sessions and lecture changes stay in Termine, the page keeps only other dates, such as an exam review (review o3: B110,
 * "bestanden", showed "zweite Vorlesung statt Übung"). A class drops out once it has ended, a timetable session or a teaching
 * date alike; other dates stay through their day. The ILIAS calendar's session for a timetable session only names it
 * (`iliasDateEvents`): the session's row stands for both and carries its title, as Heute's session sheet does (review b3:
 * B290's seminar listed from Alma and from ILIAS; then it lost "Session 6: Global Value Chains").
 */
export function moduleAgenda(
  data: EventData,
  timetable: Timetable,
  code: ModuleCode,
  today: IsoDate,
  minute: number,
): AgendaItem[] {
  const done = isDone(stateOf(data.modules, code)?.status ?? "open");
  const ended = (date: IsoDate, endMinute: number | undefined) =>
    date === today && endMinute !== undefined && endMinute <= minute;
  const moduleEvents = visibleEvents(data, today).filter((e) => e.moduleCode === code);
  const iliasTitle = (session: Session) =>
    moduleEvents.find((e) => e.category === "teaching" && namesSession(e, [session]))?.title;
  const sessions = (done ? [] : entriesBetween(timetable, today, addDays(today, 21)))
    .filter(
      (e) =>
        e.series.moduleCode === code && e.session.status !== "cancelled" && !ended(e.session.date, e.session.endMinute),
    )
    .slice(0, 3)
    .map(({ series, session }) => {
      const ilias = iliasTitle(session);
      return {
        at: at(session.date, session.startMinute),
        item: { kind: "session", series, session, ...(ilias ? { ilias } : {}) } as const,
      };
    });
  const own = new Set(timetable.series.filter((s) => s.moduleCode === code).map((s) => s.id));
  const taught = timetable.sessions.filter((s) => own.has(s.seriesId));
  const events = moduleEvents
    .filter((e) => lastDay(e) >= today && e.category !== "exam")
    .filter((e) => e.category !== "teaching" || !(done || ended(lastDay(e), e.endMinute) || namesSession(e, taught)))
    .slice(0, 3)
    .map((event) => ({ at: at(event.start, event.startMinute ?? 0), item: { kind: "event", event } as const }));
  return [...sessions, ...events]
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
    .slice(0, 3)
    .map((entry) => entry.item);
}

const at = (date: IsoDate, minute: number) => `${date}${String(minute).padStart(4, "0")}`;

/** An ILIAS session object at the slot of one of these sessions (`iliasDateEvents` made it module teaching for that). */
function namesSession(event: StudyEvent, sessions: readonly Session[]): boolean {
  const { startMinute, endMinute } = event;
  if (event.source !== "ilias" || startMinute === undefined) return false;
  return sessions.some(
    (s) => s.date === event.start && sameSlot(s, { startMinute, ...(endMinute !== undefined ? { endMinute } : {}) }),
  );
}

/** The module's course page in Alma, from the student's Alma timetable: the newest semester's lecture first. */
export function almaPage(timetable: Timetable, code: ModuleCode): string | null {
  const linked = timetable.series
    .filter((s) => s.moduleCode === code && s.sourceUrl)
    .sort(
      (a, b) => compareSemesters(b.semester, a.semester) || Number(b.kind === "lecture") - Number(a.kind === "lecture"),
    );
  return linked[0]?.sourceUrl ?? null;
}
