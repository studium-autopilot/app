/**
 * Law's Schwerpunkt, Universitätsprüfung and Freiversuch in words (`FocusScreen`, `FreeAttemptScreen`, Studium's "Examen"). A day
 * stands here only where an office printed it or the JAPrO's own count gives it; what hangs on a decision says on whose. Pure.
 */
import {
  attemptLimits,
  compulsorySws,
  focusArea,
  focusRelevant,
  FOCUS_RULES,
  FREE_ATTEMPT_RULES,
  isDone,
  nextUniversityExam,
  stateOf,
  universityExams,
  type AttemptLimits,
  type ExamLimit,
  type FocusArea,
  type FocusCourse,
  type FocusGroup,
  type IsoDate,
  type RuleText,
  type Sitting,
  type StudyData,
} from "@studium-autopilot/core";
import { count, fullDate, joinParts } from "../../ui/text";
import { mergedRules, ruleLine, type RuleGroup, type RuleLine } from "../model/rules";

const SEASON = { spring: "Frühjahr", autumn: "Herbst" } as const;
const TERM = { winter: "Wintersemester", summer: "Sommersemester" } as const;
const DUTY = { compulsory: "Pflichtfächer", choice: "Wahlpflichtfächer", elective: "Wahlfächer" } as const;

export const sittingName = ({ season, year }: Sitting) => `${SEASON[season]} ${year}`;
export const areaName = (area: Pick<FocusArea, "id" | "name">) => `${area.id} ${area.name}`;

const said = (rule: RuleText) => ruleLine(rule.wording, rule);

/** "Pflichtfächer im Wintersemester", "Wahlfächer in jedem Semester". */
export const groupLabel = ({ duty, term }: FocusGroup) =>
  `${DUTY[duty]} ${term ? `im ${TERM[term]}` : "im Winter und Sommer"}`;

/** "2–3 SWS · nach Angebot · ab dem 5. Semester". */
export function courseMeta(course: FocusCourse): string {
  return joinParts(
    `${course.sws} SWS`,
    course.asOffered && "nach Angebot",
    course.fromStudySemester !== undefined && `ab dem ${course.fromStudySemester}. Semester`,
    course.note,
  );
}

const WRITTEN = { exam: "Klausur", paper: "Studienarbeit", either: "Klausur oder Studienarbeit" } as const;

/** What the exam of an area asks for, its form, its parts and its days. */
export function focusExamGroups(area: FocusArea, minSws: number, today: IsoDate): RuleGroup[] {
  const { min, max } = compulsorySws(area);
  const plan = {
    sources: [{ doc: "Studienplan Schwerpunktbereich (ab WS 2026/27)", ref: area.id, kind: "modelPlan" as const }],
  };
  const choice = area.minChoice
    ? `, dazu mindestens ${area.minChoice} der ${area.courses.filter((c) => c.duty === "choice").length} Wahlpflichtfächer`
    : "";
  const papers = area.written !== "exam" || (area.paperUntil !== undefined && area.paperUntil >= today);
  // An area that gives up the Studienarbeit hands out its last one on a day of its own.
  const lastPaperDay = (day: IsoDate) =>
    area.paperUntil !== undefined && area.paperUntil < day ? area.paperUntil : day;
  const days = universityExams(today).flatMap((exam): RuleLine[] => {
    const klausur = area.written === "paper" ? "" : `Klausur am ${fullDate(exam.written)}, `;
    const oral = `mündliche Prüfung voraussichtlich ${fullDate(exam.oral[0])} bis ${fullDate(exam.oral[1])}`;
    const paper = papers ? `, Studienarbeit zugeteilt bis ${fullDate(lastPaperDay(exam.paperBy))}` : "";
    const registration = `Anmeldung ${exam.applyBy >= today ? "bis" : "war bis"} ${fullDate(exam.applyBy)}`;
    return [
      { text: `${sittingName(exam)}: ${registration}${paper}`, basis: null, sources: "" },
      {
        text: klausur ? `${klausur}${oral}` : oral.replace("mündliche", "Mündliche"),
        basis: null,
        sources: "Prüfungsamt der Juristischen Fakultät, Termine",
      },
    ];
  });
  return [
    {
      title: "Anmeldung",
      lines: [
        ...days,
        said(FOCUS_RULES.deadline),
        ...(papers && !area.paperUntil ? [said(FOCUS_RULES.paperDeadline)] : []),
        ...(papers ? [said(FOCUS_RULES.paperApply)] : []),
      ],
    },
    {
      title: "Was du brauchst",
      lines: [
        ruleLine(
          `Mindestens ${minSws} SWS in diesem Schwerpunktbereich, darin alle Pflichtfächer (${min === max ? min : `${min} bis ${max}`} SWS)${choice}`,
          null,
          mergedRules({ sources: FOCUS_RULES.minimum.sources }, plan),
        ),
        said(FOCUS_RULES.admission),
      ],
    },
    {
      title: `Schriftlicher Teil: ${WRITTEN[area.written]}`,
      lines: [
        ...(area.written === "either" ? [said(FOCUS_RULES.either)] : []),
        ...(area.written !== "paper" ? [said(FOCUS_RULES.exam)] : []),
        ...(area.written !== "exam" ? [said(FOCUS_RULES.paper)] : []),
        ...(area.written === "exam" && papers && area.paperUntil
          ? [
              {
                text: `Eine Studienarbeit gibt die Fakultät hier noch bis ${fullDate(area.paperUntil)} aus`,
                basis: null,
                sources: "Juristische Fakultät, Mitteilung vom 17.12.2026",
              },
            ]
          : []),
        said(FOCUS_RULES.formChange),
      ],
    },
    { title: "Mündlicher Teil und Ergebnis", lines: [said(FOCUS_RULES.oral), said(FOCUS_RULES.result)] },
  ];
}

/** The limit's day, or why there is none to name. */
function applyLine(limit: ExamLimit): string | null {
  if (limit.applyBy === null) return null;
  return limit.open ? `Meldefrist bis ${fullDate(limit.applyBy)}` : `Die Meldefrist war der ${fullDate(limit.applyBy)}`;
}

export interface LimitText {
  /** "Herbst 2028" */
  value: string;
  /** What the value is, above it. */
  label: string;
  lines: readonly string[];
}

/**
 * The limit as the count gives it, then what could move it. With leave the value is the earliest reading, every leave semester
 * counted, and the line names the latest: which of the two holds, the Landesjustizprüfungsamt decides.
 */
export function limitText(limits: AttemptLimits, kind: "freeAttempt" | "improvement"): LimitText {
  const limit = limits[kind];
  const n = kind === "freeAttempt" ? 8 : 10;
  const later = limits.withoutLeave?.[kind];
  const leave = limits.leave;
  const many = leave.length > 1;
  return {
    value: sittingName(limit),
    label:
      kind === "improvement"
        ? "Beim ersten Mal bestehen, spätestens in der Staatsprüfung"
        : limit.open
          ? "Spätestens in der Staatsprüfung"
          : "Letzter Termin nach Semestern gezählt",
    lines: [
      `Die Prüfung am Ende des ${n}. Semesters, gezählt ab dem ${limits.start} ohne Unterbrechung`,
      applyLine(limit),
      later
        ? `${many ? "Deine Urlaubssemester zählen" : `Dein Urlaubssemester ${leave[0]} zählt`} dabei mit. Bei einem der Gründe unten kann ${many ? "ein Urlaubssemester" : "es"} außer Betracht bleiben, dann wäre es ${many ? "höchstens " : ""}${sittingName(later)}. Das entscheidet das Landesjustizprüfungsamt`
        : null,
      !limit.open && !later?.open
        ? "Ein späterer Termin kommt nur infrage, wenn Semester aus einem der Gründe unten nicht zählen"
        : null,
    ].filter((line): line is string => line !== null),
  };
}

/** After the Staatsprüfung is passed only what its repetition needs of them: which semesters count, and the Meldefrist. */
export function freeAttemptGroups(limits: AttemptLimits | null, passed = false): RuleGroup[] {
  const r = FREE_ATTEMPT_RULES;
  // Only who began before SS 2022 has such a semester.
  const pandemic = limits !== null && /^(?:WS 20(?:1\d|20|21)|SS 20(?:1\d|20|21))/.test(limits.start);
  return [
    ...(passed
      ? []
      : [
          { title: "Was er bringt", lines: [said(r.what)] },
          { title: "Was er voraussetzt", lines: r.conditions.map(said) },
        ]),
    {
      title: "Diese Semester zählen nicht mit",
      lines: [...r.uncounted, r.uncountedMost, ...(pandemic ? [r.pandemic] : [])].map(said),
    },
    { title: "Anmeldung", lines: [said(r.deadline)] },
  ];
}

export const improvementGroups = (): RuleGroup[] => [
  {
    title: "Für eine bessere Note wiederholen",
    lines: [said(FREE_ATTEMPT_RULES.improvement), said(FREE_ATTEMPT_RULES.traineeship)],
  },
];

export const statePassed = ({ modules }: Pick<StudyData, "modules">) =>
  isDone(stateOf(modules, "StP")?.status ?? "open");

export interface ExamRow {
  key: "focus" | "attempt";
  title: string;
  meta: string;
}

/**
 * Studium's "Examen" for law: the Schwerpunktbereich and the Freiversuch, each with where the student stands, from the semester
 * the Schwerpunkt matters or once one is chosen. Once the Staatsprüfung is passed its row is the Notenverbesserung's, whose last exam
 * hangs on when it was passed.
 */
export function examRows(study: StudyData, today: IsoDate, studySemester: number | null): ExamRow[] {
  const { catalog, modules, profile } = study;
  if (!focusRelevant(catalog, modules, studySemester) || !catalog.focus) return [];
  const area = focusArea(catalog, modules);
  const limits = attemptLimits(profile, today);
  const passed = statePassed(study);
  const limit = limits?.freeAttempt;
  const moved = limits?.withoutLeave ? "oder später, je nach Urlaubssemester" : null;
  const when = passed
    ? "spätestens in der übernächsten Prüfung nach dem Bestehen"
    : limit
      ? limit.open
        ? joinParts(`spätestens ${sittingName(limit)}`, moved, limit.applyBy && `Meldefrist ${fullDate(limit.applyBy)}`)
        : joinParts(`nach Semestern gezählt bis ${sittingName(limit)}`, moved)
      : "Trag deinen Studienbeginn ein";
  const next = nextUniversityExam(today);
  const focusDone = isDone(stateOf(modules, catalog.focus.exam)?.status ?? "open");
  return [
    {
      key: "focus",
      title: area ? areaName(area) : "Schwerpunktbereich",
      meta: area
        ? joinParts("Schwerpunktbereich", !focusDone && next && `nächste Anmeldung bis ${fullDate(next.applyBy)}`)
        : `noch offen, ${count(catalog.focus.areas.length, "Bereich", "Bereiche")} zur Wahl`,
    },
    { key: "attempt", title: passed ? "Notenverbesserung" : "Freiversuch", meta: when },
  ];
}
