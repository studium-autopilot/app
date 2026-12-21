/** The module list of Studium (which modules show, by Teil or as the Studienverlauf, the search) and the module page's agenda. Pure, on core's study rules. */
import {
  addDays,
  assignment,
  compareSemesters,
  entriesBetween,
  gradeGroups,
  inPlan,
  overallGrade,
  isDone,
  lastDay,
  moduleProcedureOf,
  placement,
  sameSlot,
  stateOf,
  studyTimeline,
  titleKey,
  trackRules,
  visibleEvents,
  type CourseSeries,
  type EventData,
  type IsoDate,
  type Milestone,
  type ModuleCode,
  type ModuleFacts,
  type ModuleState,
  type ModuleStatus,
  type GradeScale,
  type OrientationRule,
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
import { milestoneSemester } from "./journeyModel";

export interface ModuleItem {
  module: ModuleFacts;
  state: ModuleState | undefined;
  semester: SemesterName | null;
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

export interface GradePart {
  /** The blocks of the group as the regulations name them: "Schwerpunktbereiche und Bachelorarbeit". */
  name: string;
  weight: number;
  /** On the part's own scale where it has one (`scale`), else the degree's. */
  mean: number | null;
  /** A part on its own scale (a Nebenfach in Punkten); its degree has no Gesamtnote. */
  scale?: GradeScale;
  /** The decimals `mean` is shown with: a part's Fachnote keeps its own (a KRPO Nebenfach's two), a group the Gesamtnote's. */
  decimals: number;
  /** ECTS graded so far, and the ECTS the group ends with. */
  graded: number;
  total: number;
}

/** The thesis where the frame weighs it on its own, as Einstellungen' row asks for its subject. */
const THESIS_PART = "Abschlussarbeit";

/**
 * The weighted groups of the Gesamtnote with the names of their blocks, the smaller share first (a plain average: one group). A
 * degree made of parts has its parts instead, in the frame's order: each part's Fachnote by its name, and the thesis where the
 * frame weighs it on its own (Lehramt).
 */
export function gradeParts(study: StudyData): GradePart[] {
  const rules = trackRules(study.catalog, study.profile.track);
  const parts = rules.grade.parts;
  if (parts) {
    const groups = gradeGroups(study.catalog, study.modules, study.profile.track, study.courses);
    const grades = overallGrade(study.catalog, study.modules, study.profile.track, study.courses).parts ?? [];
    return grades.map((grade, index) => {
      const scale = grade.part === "thesis" ? undefined : study.catalog.composition?.parts[grade.part]?.scale?.grades;
      return {
        name: grade.part === "thesis" ? THESIS_PART : (study.catalog.composition?.parts[grade.part]?.name ?? ""),
        weight: grade.weight,
        mean: grade.mean,
        decimals: parts[index]?.decimals ?? study.catalog.grades.decimals,
        ...(scale ? { scale } : {}),
        graded: grade.ects,
        total: (parts[index]?.groups ?? []).reduce((total, group) => total + (groups[group]?.total ?? 0), 0),
      };
    });
  }
  const blockName = (id: string) => rules.blocks.find((block) => block.id === id)?.name ?? id;
  const names = (ids: readonly string[]) => {
    const all = ids.map(blockName);
    return all.length > 1 ? `${all.slice(0, -1).join(", ")} und ${all[all.length - 1]}` : (all[0] ?? "");
  };
  // A group that ends with no ECTS and has no grade weighs nothing: a Wahlpflicht alternative not chosen (Nebenfach
  // Rechtswissenschaft's large module, or the small one with Grundlagen des Rechts) would read "0 %, 0 / 0 ECTS benotet".
  return gradeGroups(study.catalog, study.modules, study.profile.track, study.courses)
    .filter((group) => group.total > 0 || group.mean !== null)
    .map((group) => ({
      name: names(group.blocks),
      weight: group.weight,
      mean: group.mean,
      decimals: study.catalog.grades.decimals,
      graded: group.ects,
      total: group.total,
    }))
    .sort((a, b) => a.weight - b.weight);
}

/**
 * The Orientierungsprüfung as slots of its smallest module (EcoBA: 24 ECTS = four 6-ECTS slots): each passed module fills as
 * many as its ECTS make, named by its code; the rest stay empty. Null where the track has none. `rule`: one part's own, in a
 * degree made of parts.
 */
export function orientationSlots(
  study: StudyData,
  passed: readonly ModuleCode[],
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
  return Array.from({ length: count }, (_, i) => filled[i] ?? null);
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
    // As the grid has them: a module the model plan spreads (SQ100) belongs to both of its semesters.
    const here = new Set(semester.modules.map((m) => m.code));
    return {
      key: name,
      semester,
      items: items.filter((i) => here.has(i.module.code)),
      choosable: study.catalog.modules
        .filter((m) => outside.includes(m.code))
        .map((module) => itemOf(study, progress.timeline, module)),
      milestones: progress.milestones.filter((m) => milestoneSemester(progress, m) === name),
    };
  });
  const shown = groups.filter(
    (g) => g.semester?.when !== "future" || g.items.length || g.milestones.length || g.choosable.length,
  );
  const open = items.filter((i) => i.semester === null);
  return open.length ? [...shown, { key: "none", semester: null, items: open, choosable: [], milestones: [] }] : shown;
}

export function timelineOf(study: StudyData, today: IsoDate): StudyTimeline {
  return studyTimeline(
    study.profile,
    study.calendar,
    today,
    trackRules(study.catalog, study.profile.track).regularStudySemesters,
  );
}

/** The thesis of some track of the programme. */
/** Where no exam rules say how many attempts a module has: three, as most general parts allow. */
const DEFAULT_ATTEMPTS = 3;

/**
 * The attempts the module page's "Versuch" offers: up to the module's own part's limit (two under the AT B.A. Computerlinguistik),
 * and one stored beyond it as well, so the row still shows it.
 */
export function attemptChoices(catalog: ProgrammeCatalog, code: ModuleCode, stored: number | undefined): string[] {
  const max = Math.max(moduleProcedureOf(catalog, code)?.retake.maxAttempts ?? DEFAULT_ATTEMPTS, stored ?? 1);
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
