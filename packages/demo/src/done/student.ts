/**
 * The finished student (docs/demo.md › Finished study): Economics, started six semesters before today's, every module of the
 * regulations passed in the semester the model plan puts it (30 ECTS each), the thesis last, so 180 of 180 ECTS once the regular
 * study time is over. Nothing left to plan, write or register for: no to-dos, own dates, ticks, decks or group choices, no course
 * booked in Alma (`almaOf`), and every registration window of the central data and the ILIAS group hidden (`hidden.ts`), so
 * Anmeldungen is empty. The key skills are three SQ courses and SQ100 itself stays open, as for a student who enters their
 * courses (docs/demo.md says what Studium's semesters then read). Zielnote 2,0 against a Gesamtnote of 1,81, so the Zielnote
 * reads "Erreicht"; a better one typed in the harness reads "Nicht erreicht". Every grade is invented.
 */
import {
  nextSemester,
  semesterOfDate,
  type Clock,
  type EventState,
  type ModuleState,
  type SemesterName,
} from "@studium-autopilot/core";
import { demoDay } from "../dates";
import type { DemoUserData } from "../student/userData";

/** Code, grade, study semester (1–6) and, for a module of no area of its own, the area it counts in. */
type Passed = readonly [code: string, grade: number, semester: number, countsIn?: string];

/**
 * The 84 ECTS of compulsory modules, 75 in three areas (Economic Policy 30, International Economics 27, Elective Studies 18) and
 * the thesis' 12, 30 ECTS a semester and 21 in the sixth; the key skills' 9 are the three courses of `DONE_COURSES`.
 */
const PASSED: readonly Passed[] = [
  ["B110", 2.3, 1],
  ["E101", 1.7, 1],
  ["S100", 2.7, 1],
  ["S110", 2.0, 1],
  ["B180", 2.0, 1],
  ["B130", 2.3, 2],
  ["B200", 3.0, 2],
  ["E130", 1.3, 2],
  ["E170", 2.0, 2],
  ["S111", 2.7, 2],
  ["B240", 2.3, 3],
  ["E210", 1.7, 3],
  ["E230", 1.3, 3],
  ["S220", 2.0, 3],
  ["E311", 1.7, 3],
  ["E313", 1.3, 4],
  ["E314", 1.7, 4],
  ["E315", 2.0, 4],
  ["E333", 1.3, 4],
  ["B220", 2.3, 4, "electiveStudies"],
  ["E374", 1.3, 5],
  ["E375", 1.7, 5],
  ["E376", 2.0, 5],
  ["B290", 1.7, 5, "electiveStudies"],
  ["B250", 2.0, 5, "electiveStudies"],
  ["E330", 1.7, 6],
  ["BA302", 1.3, 6],
];

const DONE_COURSES = [
  { id: "done-sq-1", title: "Präsentieren auf Englisch", ects: 3, passed: true },
  { id: "done-sq-2", title: "Wissenschaftliches Schreiben", ects: 3, passed: true },
  { id: "done-sq-3", title: "Tabellenkalkulation für Fortgeschrittene", ects: 3, passed: true },
];

/**
 * The finished student on the clock's day; `hidden` are the ids of the registration windows to hide (every one of the central
 * data and the S100 tutorial group's in ILIAS, `doneHiddenEvents`), stamped `now`.
 */
export function doneUserData(clock: Clock, hidden: readonly string[]): DemoUserData {
  const day = demoDay(clock);
  // Today's semester is the seventh: the six regular ones lie behind, so the regular study time is over.
  const studyStart = nextSemester(semesterOfDate(day.today), -6);
  const semester = (n: number): SemesterName => nextSemester(studyStart, n - 1);
  const now = clock.now();
  return {
    profile: { studyStart, track: "economics", leaveSemesters: [], targetGrade: 2.0 },
    moduleStates: PASSED.map(([code, grade, n, countsIn]): ModuleState => ({
      code,
      status: "passed",
      grade,
      attempt: 1,
      plannedSemester: semester(n),
      ...(countsIn ? { countsIn } : {}),
    })),
    courses: DONE_COURSES,
    todos: [],
    ticks: [],
    events: [],
    eventStates: hidden.map((eventId): EventState => ({ eventId, done: false, hidden: true, updatedAt: now })),
    groupChoices: [],
    decks: [],
    learningEvents: [],
    ownLists: [],
  };
}
