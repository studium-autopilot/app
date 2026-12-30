/**
 * The demo student's own data, as the app stores it: profile, module states with invented grades, to-dos, study-plan ticks,
 * own events with a note, a group choice, flashcard decks. All dates hang on the clock. The student is in the 3rd study semester (Economics),
 * passed the first year except S100 (second attempt now) and B180 (moved to this semester).
 */
import {
  addDays,
  nextSemester,
  type Clock,
  type EventState,
  type ModuleState,
  type OwnCourse,
  type OwnList,
  type StudyEvent,
  type LearningEvent,
  type StudyProfile,
  type TickRecord,
  type Todo,
} from "@studium-autopilot/core";
import { demoDay, type DemoDay } from "../dates";
import { edgeUserData } from "../edge/student";
import { largeUserData } from "../large/student";
import { NORMAL_DEMO, type DemoVariant } from "../variant";
import { worstUserData } from "../worst";
import { demoDecks, demoLearningEvents, type DemoDeck } from "./decks";

export interface DemoUserData {
  profile: StudyProfile;
  moduleStates: ModuleState[];
  courses: OwnCourse[];
  todos: Todo[];
  /** Study-plan ticks by chapter number and title; `matchTicks` finds their keys in the current `kapitel.json`. */
  ticks: TickRecord[];
  /**
   * Own entries: an exam in three weeks that the central data has no date for (so it never repeats a central exam) and a study
   * group tomorrow (with a note in `eventStates`).
   */
  events: StudyEvent[];
  eventStates: EventState[];
  /**
   * The student's group per course (`CourseGroups.key`, series id): S220's exercise group 4 of the central snapshot, which Alma
   * cancelled after they chose it, so S220 asks for another group. The snapshot's ids, not the clock's semester.
   */
  groupChoices: { course: string; seriesId: string }[];
  decks: DemoDeck[];
  /** Ratings on the S100 deck over the last four weeks (`demoLearningEvents`); in the edge case a B180 leech's too. */
  learningEvents: LearningEvent[];
  /** Own chapter lists: none; in the edge case E210's, made before the central one (`edge/student.ts`). */
  ownLists: OwnList[];
}

const GRADES_FIRST_YEAR: readonly [code: string, grade: number, semester: 0 | 1][] = [
  ["B110", 2.3, 0],
  ["E101", 1.7, 0],
  ["S110", 2.0, 0],
  ["B130", 2.3, 1],
  ["B200", 3.0, 1],
  ["E130", 1.3, 1],
  ["E170", 2.0, 1],
  ["S111", 2.7, 1],
];

function ownEvent(
  id: string,
  fields: Partial<StudyEvent> & Pick<StudyEvent, "title" | "category" | "start">,
): StudyEvent {
  return {
    id: `own:${id}`,
    source: "own",
    optional: false,
    estimated: false,
    resit: false,
    interimTest: false,
    cancelled: false,
    ...fields,
  };
}

/**
 * The demo student; in the worst case (`worst.ts`) with its first name, a long to-do and long dates, in the edge case
 * (`edge/student.ts`) with an own E210 list and a leech, in the real-size one (`large/`) taking S110 this semester; the finished
 * student (`done/`) as the variant makes it.
 */
export function demoUserData(clock: Clock, variant: DemoVariant = NORMAL_DEMO): DemoUserData {
  if (variant.data === "done") return variant.student(clock);
  const day = demoDay(clock);
  const data = normalUserData(clock, day);
  if (variant.data === "worst") return worstUserData(data, day.today, variant.firstName);
  if (variant.data === "edge") return edgeUserData(data, day.today, clock.now());
  if (variant.data === "large") return largeUserData(data, day);
  if (variant.data === "new") return { ...data, ticks: [] };
  return data;
}

function normalUserData(clock: Clock, day: DemoDay): DemoUserData {
  const studyStart = nextSemester(day.winter, -2);
  const secondSemester = nextSemester(studyStart);
  const now = clock.now();
  const exam = ownEvent("demo-exam-b290", {
    title: "Klausur Global Strategy",
    category: "exam",
    moduleCode: "B290",
    start: addDays(day.today, 21),
    startMinute: 600,
    endMinute: 720,
    place: "Kupferbau, Hörsaal 25",
  });
  const studyGroup = ownEvent("demo-lerngruppe-b180", {
    title: "Lerngruppe Jahresabschluss",
    category: "event",
    moduleCode: "B180",
    start: addDays(day.today, 1),
    startMinute: 1080,
    endMinute: 1170,
    place: "Universitätsbibliothek, Gruppenraum 3",
  });

  return {
    profile: { studyStart, track: "economics", leaveSemesters: [], targetGrade: 2.0 },
    moduleStates: [
      ...GRADES_FIRST_YEAR.map(([code, grade, semester]): ModuleState => ({
        code,
        status: "passed",
        grade,
        attempt: 1,
        plannedSemester: semester === 0 ? studyStart : secondSemester,
      })),
      { code: "S100", status: "registered", attempt: 2, plannedSemester: day.winter },
      { code: "B180", status: "running", plannedSemester: day.winter },
      { code: "E210", status: "running", plannedSemester: day.winter },
      { code: "E230", status: "running", plannedSemester: day.winter },
      { code: "S220", status: "running", plannedSemester: day.winter },
      { code: "B290", status: "running", plannedSemester: day.winter, countsIn: "electiveStudies" },
    ],
    courses: [{ id: "demo-sq-1", title: "Präsentieren auf Englisch", ects: 3, passed: true }],
    todos: [
      {
        id: "demo-todo-1",
        text: "Altklausur WS 2024/25 durchrechnen",
        moduleCode: "S100",
        due: addDays(day.today, 10),
        done: false,
      },
      {
        id: "demo-todo-2",
        text: "Buchungssätze aus Kapitel II wiederholen",
        moduleCode: "B180",
        due: addDays(day.today, 3),
        done: false,
      },
      { id: "demo-todo-3", text: "Gruppe für die Fallstudie finden", moduleCode: "B290", done: false },
      { id: "demo-todo-4", text: "Bibliotheksausweis verlängern", done: false },
      { id: "demo-todo-5", text: "Prüfungsanmeldung in Alma prüfen", due: addDays(day.today, -2), done: true },
    ],
    ticks: [
      { moduleCode: "S100", number: "1", title: "Lineare Algebra" },
      { moduleCode: "S100", number: "2", title: "Eigenschaften von univariaten Funktionen" },
      { moduleCode: "B180", number: "I", title: "Gegenstand und Zweck des betrieblichen Rechnungswesens" },
      { moduleCode: "B180", number: "1", title: "Buchführung", parent: { number: "II", title: "Finanzbuchhaltung" } },
      {
        moduleCode: "B180",
        number: "2",
        title: "Doppelte Buchführung: Soll an Haben",
        parent: { number: "II", title: "Finanzbuchhaltung" },
      },
    ],
    events: [exam, studyGroup],
    eventStates: [
      {
        eventId: studyGroup.id,
        done: false,
        hidden: false,
        note: "Buchungssätze aus Blatt 3 mitbringen.",
        updatedAt: now,
      },
    ],
    groupChoices: [{ course: "WS 2026/27|S220|exercise", seriesId: "central:ws-2026-27-s220-uebung-318b9954" }],
    decks: demoDecks(),
    learningEvents: demoLearningEvents(now),
    ownLists: [],
  };
}
