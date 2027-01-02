/**
 * What the Studienreise says (Obsidian's verlauf.js `stEcts`, `reiseDaten`): per station its number, the semester's short name
 * and one figure ("0 / 30 ECTS" up to today, "30 geplant" or "offen" later), the shares of its ring; the goal with the degree
 * and the forecast's date; the milestones as diamonds with what they are and when; the line over the path ("Tag 42 von 1096 ·
 * noch 1054 Tage"), the next milestone under it, and the forecast, which the summary at the page's top says (`StudySummary`).
 */
import {
  daysBetween,
  milestoneDeadline,
  trackRules,
  unitOf,
  type AmountUnit,
  type IsoDate,
  type Milestone,
  type MilestoneKind,
  type OrientationKind,
  type OrientationStatus,
  type StudyData,
  type StudyProgress,
} from "@studium-autopilot/core";
import { amount, completeText, count, decimal, distance, fullDate, joinParts, ORIENTATION_LABEL } from "../../ui/text";
import { onePerDay, type DayMilestone } from "./milestoneDays";
import { runningText } from "./runningModules";
import { monthsText, ruleBasis } from "../model/rules";

export interface StationView {
  key: string;
  start: IsoDate;
  end: IsoDate;
  /** In the ring: the study semester, a dash for a leave semester. */
  number: string;
  lines: readonly [string, string];
  /** Of the semester's share of the degree (30 ECTS), the ring's pale and full parts; a past semester shows only what is done. */
  planned: number;
  done: number;
  when: "past" | "current" | "future";
  /** Past the regular study time: the forecast needs it. */
  extra: boolean;
  leave: boolean;
  accessibilityLabel: string;
}

/** `option`: a step for those who want it (a semester abroad); `passed`: a step the app can't check whose date is behind us. */
export type DiamondState = "done" | "open" | "missed" | "option" | "passed";

export interface MilestoneView {
  /** One per diamond: a Staatsexamen has three of one kind. */
  key: string;
  kind: MilestoneKind;
  date: IsoDate;
  /** Where the path draws it: a done step where it was reached (the Orientierungsprüfung passed a year early), else its date. */
  at: IsoDate;
  /** Done or over: on the walked path behind "Du bist hier", never ahead of it. */
  behind: boolean;
  /** On the path ("Orientierung"). */
  label: string;
  /** In the bubble a tap opens: the name and when ("bis 30.09.2028"). */
  title: string;
  detail: string;
  state: DiamondState;
  /** The semester it is drawn in (`milestoneSemester`), selected with it. */
  semester: string | null;
}

/**
 * A milestone's name; with `part`, one part's own (a degree made of parts: "Orientierungsprüfung Englisch"); with `index`, one of
 * the further exams with a deadline ("Zwischenprüfung").
 */
export type MilestoneName = (kind: MilestoneKind, part?: number, index?: number) => string;

export interface JourneyView {
  stations: readonly StationView[];
  goal: { lines: readonly [string, string]; reached: boolean; late: boolean; accessibilityLabel: string };
  milestones: readonly MilestoneView[];
  /** Over the path: "Tag 42" and "von 1096 · noch 1054 Tage", one sentence before the start and after the end. */
  head: { day: string | null; rest: string };
  next: string | null;
  forecast: ForecastView | null;
}

/** How long the study takes: "8 Semester" where that is past the regular study time (`late`); `done` once every ECTS is in. */
export interface ForecastView {
  text: string;
  state: "late" | "onTrack" | "done";
}

const SHORT_LABEL: Readonly<Partial<Record<MilestoneKind, string>>> = {
  chooseTrack: "Variante",
  orientation: "Orientierung",
  abroadApplication: "Bewerbung",
  studyAbroad: "Ausland",
  thesisAllocation: "Themenwahl",
  allExams: "Frist",
};

/** "WS 2026/27" → "WS 26/27", "SS 2027" → "SS 27". */
export function semesterShort(name: string): string {
  return name.replace(/^(WS|SS) \d\d(\d\d)/, "$1 $2");
}

/** "30.09.29", with "ca." where the calendar only estimates it. */
function goalDate(date: IsoDate, estimated: boolean): string {
  return `${estimated ? "ca. " : ""}${fullDate(date).slice(0, 6)}${date.slice(2, 4)}`;
}

/** The degree's short name from the programme's official one ("B.Sc. International Economics" → "B.Sc."). */
export function degreeShort(programme: string): string {
  return /^([BM]\.(?:Sc|A|Ed)\.)/.exec(programme)?.[1] ?? "Abschluss";
}

/** What a milestone is waiting for, or that it's done ("bis 30.09.2028", "gewählt"), and where the regulations set it. */
export function milestoneMeta(
  milestone: DayMilestone,
  orientation: OrientationKind = "orientationExam",
  unit: AmountUnit = "ects",
): string {
  const date = `${milestone.estimated ? "voraussichtlich " : ""}${fullDate(milestone.date)}`;
  const when = (() => {
    switch (milestone.kind) {
      case "chooseTrack":
        return milestone.done ? "gewählt" : `bis ${date}`;
      case "orientation":
      case "furtherDeadline":
        return milestone.done ? ORIENTATION_LABEL[orientation].done : `bis ${date}`;
      case "abroadApplication":
      case "thesisAllocation":
        return milestone.done ? "erledigt" : monthsText(milestone.months ?? [], milestone.date);
      case "studyAbroad":
        return "empfohlen in diesem Semester";
      case "thesis":
        return milestone.done ? "bestanden" : `ab ${date}`;
      case "degree":
        return milestone.done ? completeText(unit) : date;
      case "allExams":
        return milestone.done ? completeText(unit) : `bis ${date}`;
      case "stateExamApplication":
        return `bis ${date}`;
      case "stateExamLatest":
        return milestone.done ? "erledigt" : `spätestens ${date}`;
    }
  })();
  const rules = milestone.rules ?? (milestone.rule ? [milestone.rule] : []);
  const bases = [...new Set(rules.map(ruleBasis).filter((basis): basis is string => Boolean(basis)))];
  return joinParts(when, ...bases);
}

/**
 * The Orientierungsprüfung a milestone stands for: its own part's in a degree made of parts, or only the merged parts' combined
 * status when `onePerDay` merged same-day milestones (never lumping in an unrelated third part), else the track's.
 */
export function milestoneOrientation(
  progress: StudyProgress,
  milestone: DayMilestone,
): OrientationStatus | null | undefined {
  if (milestone.parts && milestone.parts.length > 0) {
    const own = milestone.parts
      .map((index) => progress.ects.parts?.[index]?.orientation)
      .filter((one): one is OrientationStatus => one !== null && one !== undefined);
    if (own.length === 0) return null;
    if (own.length === 1) return own[0];
    const kind: OrientationKind = own.every((one) => one.kind === "orientationExam")
      ? "orientationExam"
      : "moduleDeadline";
    return {
      kind,
      ects: own.reduce((sum, one) => sum + one.ects, 0),
      required: own.reduce((sum, one) => sum + one.required, 0),
      passed: [...new Set(own.flatMap((one) => one.passed))],
      met: own.every((one) => one.met),
      deadline: own[0]!.deadline,
      resitGraceUntil: own[0]!.resitGraceUntil,
    };
  }
  return milestoneDeadline(progress.ects, milestone);
}

/**
 * `milestoneMeta` with the milestone's own kind of Orientierungsprüfung: met Fristmodule are "erfüllt", never "bestanden". Where
 * the ordinance names an earlier semester too, that one first while it lies ahead, and the last day said to be the last, unless it hangs on when a part was failed (`assumed`).
 */
export function milestoneLine(
  progress: StudyProgress,
  milestone: DayMilestone,
  today: IsoDate,
  unit: AmountUnit = "ects",
): string {
  const exam = milestoneOrientation(progress, milestone);
  const meta = milestoneMeta(milestone, exam?.kind, unit);
  if (!exam || exam.met || exam.due === undefined) return meta;
  const { due, last } = orientationWords(exam);
  const until = exam.assumed
    ? `Wiederholung nur im Fachsemester nach dem Fehlversuch, längstens ${meta}`
    : exam.languageSemesters
      ? `${last} ${meta}, mit nachgeholten Sprachen bis zu ${count(exam.languageSemesters, "Semester", "Semester")} später`
      : `${last} ${meta}`;
  return joinParts(dueAhead(exam, today) && `${due} bis ${fullDate(exam.due)}`, until);
}

/** A Zwischenprüfung whose last semester isn't only for its repeat (theology's) is worded like an Orientierungsprüfung. */
const orientationWords = (exam: OrientationStatus) =>
  ORIENTATION_LABEL[exam.languageSemesters ? "orientationExam" : exam.kind];

/** Whether the semester the ordinance names before the last one still lies ahead of an exam that isn't passed. */
function dueAhead(exam: OrientationStatus, today: IsoDate): exam is OrientationStatus & { due: IsoDate } {
  return !exam.met && exam.due !== undefined && exam.due >= today && exam.due < exam.deadline;
}

/** Steps for those who want them (a semester abroad, applying for one): dashed, and never the next milestone. */
const OPTIONAL: ReadonlySet<MilestoneKind> = new Set(["studyAbroad", "abroadApplication"]);

/**
 * The semester a milestone stands in, one answer for the path, the tapped semester's Meilensteine and the columns, so a
 * tapped diamond selects a semester that lists it: a done step where it was reached (a passed Orientierungsprüfung the
 * semester it was passed in, the track chosen early today's), else the semester of its date.
 */
export function milestoneSemester(progress: StudyProgress, milestone: Milestone): string | null {
  const { stations } = progress.journey;
  const at = milestone.reached ?? milestone.date;
  const entry =
    stations.find((s) => s.entry.semester.start <= at && at <= s.entry.semester.end) ??
    stations.find((s) => s.entry.studySemester === milestone.studySemester);
  return entry?.entry.semester.name ?? null;
}

/**
 * What a semester the forecast added lists under the path: the milestones its diamonds stand in (it has no modules and no
 * column; the last study semester for all exams lies there once the forecast runs past it).
 */
export function forecastMilestones(progress: StudyProgress, semester: string): Milestone[] {
  return progress.milestones.filter((m) => milestoneSemester(progress, m) === semester);
}

function diamondState(milestone: Milestone): DiamondState {
  if (milestone.done === null) return OPTIONAL.has(milestone.kind) ? "option" : milestone.past ? "passed" : "open";
  if (milestone.done) return "done";
  return milestone.past ? "missed" : "open";
}

export function journeyView(
  study: StudyData,
  progress: StudyProgress,
  today: IsoDate,
  milestoneName: MilestoneName,
): JourneyView {
  const { journey, ects, timeline } = progress;
  const regular = trackRules(study.catalog, study.profile.track).regularStudySemesters;
  const unit = unitOf(study.catalog);
  const share = Math.max(1, Math.round(ects.total / regular));
  const stations = journey.stations.map(({ entry, extra }): StationView => {
    const { semester, studySemester, leave } = entry;
    const progressed = progress.semesters.find((s) => s.entry.semester.name === semester.name);
    const planned = progressed?.plannedEcts ?? 0;
    const earned = progressed?.earnedEcts ?? 0;
    // A semester's share of the ECTS; Leistungen lie unevenly, so there it is what the plan has in the semester.
    const target = unit === "ects" ? share : Math.max(planned, earned);
    const when = semester.end < today ? "past" : semester.start <= today ? "current" : "future";
    const running = progressed ? runningText(study, progressed) : null;
    const figure = leave
      ? "Urlaub"
      : when !== "future"
        ? (running ?? doneOf(earned, target, " / "))
        : planned
          ? `${decimal(planned)} geplant`
          : (running ?? "offen");
    const name = semesterShort(semester.name);
    return {
      key: semester.name,
      start: semester.start,
      end: semester.end,
      number: studySemester === null ? "–" : String(studySemester),
      lines: [name, figure],
      planned: when === "past" ? 0 : Math.min(1, Math.max(planned, earned) / Math.max(1, target)),
      done: Math.min(1, earned / Math.max(1, target)),
      when,
      extra,
      leave,
      accessibilityLabel: [
        studySemester ? `${studySemester}. Fachsemester` : leave ? "Urlaubssemester" : null,
        semester.name,
        leave
          ? null
          : (running ?? `${doneOf(earned, target, " von ")}${planned > earned ? `, ${decimal(planned)} geplant` : ""}`),
        extra ? "länger als die Regelstudienzeit" : null,
        when === "current" ? "du bist hier" : null,
      ]
        .filter(Boolean)
        .join(", "),
    };
  });

  const forecast = journey.forecast;
  const late = forecast.kind === "behind";
  const reached = ects.complete;
  const degree = degreeShort(study.catalog.programme);
  // The path shows at most four semesters past the regular ones; beyond them the goal names how many it shows, not a date.
  const shown = Math.max(0, ...journey.stations.map((s) => s.entry.studySemester ?? 0));
  const beyond = forecast.kind === "behind" && forecast.semestersNeeded > shown;
  const goal = {
    lines: [degree, beyond ? `über ${shown} Sem.` : goalDate(forecast.end, forecast.estimated)] as const,
    reached,
    late,
    accessibilityLabel: `${degree}: ${reached ? completeText(unit) : beyond ? `nach mehr als ${count(shown, "Semester", "Semestern")}` : `Abschluss ${forecast.estimated ? "voraussichtlich " : ""}${fullDate(forecast.end)}`}`,
  };

  // Only what falls on the path: the last study semester the rules allow (FS 9) shows once the forecast runs that far.
  const pathEnd = journey.stations[journey.stations.length - 1]?.entry.semester.end ?? "";
  const milestones = onePerDay(progress.milestones.filter((m) => m.kind !== "degree" && m.date <= pathEnd)).map(
    (m): MilestoneView => {
      const orientation = milestoneOrientation(progress, m);
      return {
        key: [m.kind, m.part, m.index].filter((x) => x !== undefined).join("-"),
        kind: m.kind,
        date: m.date,
        at: m.reached ?? m.date,
        behind: m.done === true || m.past,
        label:
          orientation?.kind === "moduleDeadline" && m.kind === "orientation"
            ? ORIENTATION_LABEL.moduleDeadline.name
            : (SHORT_LABEL[m.kind] ?? milestoneName(m.kind, undefined, m.index)),
        title: milestoneName(m.kind, m.part, m.index),
        detail:
          orientation && !m.done
            ? joinParts(
                milestoneLine(progress, m, today, unit),
                `${decimal(orientation.ects)} / ${amount(orientation.required, unit)}`,
              )
            : milestoneLine(progress, m, today, unit),
        state: diamondState(m),
        semester: milestoneSemester(progress, m),
      };
    },
  );

  const first = journey.stations[0]?.entry.semester;
  const day = timeline.beforeStart || progress.afterEnd ? null : `Tag ${journey.day}`;
  const head =
    timeline.beforeStart && first
      ? {
          day,
          rest: `Noch ${count(daysBetween(today, first.start), "Tag", "Tage")} bis zum Studienbeginn`,
        }
      : progress.afterEnd
        ? { day, rest: "Regelstudienzeit vorbei" }
        : { day, rest: joinParts(`von ${journey.totalDays}`, `noch ${count(journey.daysLeft, "Tag", "Tage")}`) };

  const upcoming = progress.milestones.find(
    (m) => m.kind !== "degree" && !OPTIONAL.has(m.kind) && m.done !== true && m.date >= today,
  );
  const next = upcoming ? nextLine(upcoming) : null;

  return { stations, goal, milestones, head, next, forecast: forecastView() };

  /** "0 / 30 ECTS", "0 von 4 Leistungen"; a semester the plan leaves without a Leistung says so. */
  function doneOf(earned: number, target: number, between: string): string {
    return target === 0 ? amount(0, unit) : `${decimal(earned)}${between}${amount(target, unit)}`;
  }

  /** "Orientierungsprüfung in 275 Tagen", by the semester the ordinance names first where it names one. */
  function nextLine(milestone: Milestone): string {
    const name = milestoneName(milestone.kind, milestone.part, milestone.index);
    const exam = milestoneOrientation(progress, milestone);
    return exam && dueAhead(exam, today)
      ? `${name}: ${orientationWords(exam).due} ${distance(exam.due, today)}`
      : `${name} ${distance(milestone.date, today)}`;
  }

  // The goal on the path carries the date. Nothing where there is nothing to go by yet (`regular`).
  function forecastView(): ForecastView | null {
    if (reached) return { text: completeText(unit), state: "done" };
    if (forecast.kind === "onTrack") return { text: "in der Regelstudienzeit", state: "onTrack" };
    if (forecast.kind !== "behind") return null;
    return { text: `${beyond ? `über ${shown}` : forecast.semestersNeeded} Semester`, state: "late" };
  }
}
