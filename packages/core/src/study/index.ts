/** Public API of the study model: programme catalog, semesters, study rules, exams and deadlines, timetable and view models. */
export type * from "./rules/types";
export { FACULTIES } from "./rules/types";
export {
  bundledCatalog,
  DEFAULT_PROGRAMME,
  isOtherProgramme,
  PICKABLE_PROGRAMMES,
  PROGRAMMES,
  programmeOf,
  type Degree,
  type Programme,
  type ProgrammeId,
} from "./catalog/registry";
export { OTHER_PROGRAMME } from "./catalog/other";
export { isStateExam } from "./catalog/stateExam";
export {
  catalogOf,
  choosesThesisPart,
  degreeOf,
  headedDegree,
  partOptions,
  partsForStart,
  partSlot,
  partsOfPick,
  partsWith,
  withPart,
  type DegreeParts,
} from "./catalog/degree";
export { frameOf, type Frame, type Slot } from "./catalog/frames/index";
export {
  catalogModule,
  catalogModuleInText,
  chosenTrack,
  moduleShortCode,
  moduleShortName,
  printedModuleCode,
  profileInCatalog,
  titleModuleCode,
  trackByStart,
  unitOf,
} from "./catalog/lookup";
export { CENTRAL_DEPARTMENT, departmentsOf, inCentralDepartment } from "./catalog/department";
export {
  defaultPo,
  familyOf,
  poChoices,
  poForStart,
  poOfFamily,
  programmeFamilies,
  type ProgrammeFamily,
} from "./catalog/poChoice";

export * from "./semester/semesterName";
export {
  examPeriodsFor,
  publishedCalendar,
  semesterDates,
  type BreakKind,
  type DayOff,
  type DayOffKind,
  type ExamPeriod,
  type ExamSitting,
  type LectureBreak,
  type SemesterCalendar,
  type SemesterDates,
} from "./semester/calendar";
export { isTeachingDayIn, seriesDates, teachingDays, type WeeklyRule } from "./semester/teachingDays";
export { lectureFreeDays, type LectureFreeDay } from "./semester/lectureFree";
export {
  planWeek,
  semesterWeeks,
  weekPosition,
  type PlanWeek,
  type SemesterWeek,
  type SemesterWeeks,
  type WeekPosition,
} from "./semester/weeks";
export {
  nthStudySemester,
  studySemesterNumber,
  studyStartOf,
  studyTimeline,
  type StudySemester,
  type StudyTimeline,
} from "./semester/studySemesters";

export type { StudyProfile } from "./profile";
export type { StudyData } from "./data";

export { MODULE_STATUSES, isDone, stateOf, type ModuleState, type ModuleStatus } from "./plan/status";
export {
  gradeInput,
  isGradeCompatible,
  parseDecimalGrade,
  parseGrade,
  truncateDecimals,
  type GradeInput,
} from "./plan/gradeInput";
export {
  assignment,
  countsInChoice,
  inPlan,
  mayBeAdditional,
  orientationKind,
  orientationRuleOf,
  placement,
  trackRules,
  type Assignment,
  type CountsInChoice,
  type Placement,
} from "./rules/track";
export { semesterModules, type CourseMembership } from "./rules/semesterModules";
export {
  ectsSummary,
  type BlockEcts,
  type EctsData,
  type EctsSummary,
  type OrientationStatus,
  type OwnCourse,
  type PartEcts,
} from "./rules/ects";
export { gradeGroups, overallGrade, type GradeGroup, type GroupMean, type OverallGrade } from "./rules/grade";
export { targetOutlook, type TargetOutlook } from "./rules/targetOutlook";
export {
  bestGrade,
  isPoints,
  moduleScale,
  passLimit,
  targetAsGrade,
  targetOn,
  type PointsScale,
} from "./rules/gradeScale";
export type { PartGrade } from "./rules/gradeParts";
export { planCheck, type BlockPlan, type PlanCheck } from "./rules/plan";
export { compulsorySws, focusArea, focusGroups, focusRelevant, type FocusGroup } from "./rules/focus";
export { attemptLimits, type AttemptLimits, type ExamLimit } from "./rules/freeAttempt";
export { FOCUS_RULES, FREE_ATTEMPT_RULES, type RuleText } from "./regulations/juraExams";
export { nextUniversityExam, universityExams, type Sitting, type UniversityExamDates } from "./exams/juraExamDates";
export { areaCheck, areasRelevant, type AreaCheck, type AreaTally } from "./rules/areas";

export {
  eventStateOf,
  examDateSemester,
  isRelevantEvent,
  lastDay,
  visibleEvents,
  type EventData,
} from "./exams/relevance";
export {
  allExams,
  doneInEarlierSemester,
  examFrom,
  examOf,
  examSemester,
  examsInChosenSitting,
  inChosenSitting,
  isRegistered,
  notStudentsExam,
  upcomingExams,
  type Exam,
} from "./exams/exams";
export { deadlines, type Deadline } from "./exams/deadlines";
export { doneWithTwin, namesSubmission, sameSubmission, submissionTwins } from "./exams/submissionTwins";
export { isMandatory, remindsStudent, writesExam } from "./exams/reminders";
export {
  closingDay,
  phaseOf,
  registrationRow,
  registrations,
  type Registration,
  type RegistrationOptions,
  type RegistrationPhase,
} from "./exams/registrations";

export { entriesBetween, moduleColours, type Timetable, type TimetableEntry } from "./timetable/sessions";
export { sessionRoom, type IliasSession } from "./timetable/sessionRoom";
export type { LaneLayout } from "./timetable/lanes";
export {
  weekGrid,
  withShortCodes,
  type CancelReason,
  type EmptyWeek,
  type GridItem,
  type WeekGrid,
} from "./timetable/weekGrid";
export { quietWeek, type QuietWeek } from "./timetable/quietWeek";

export { dashboardTiles, type DashboardTiles } from "./view/dashboard";
export { dueSoon, upcomingEvents, type AgendaRow } from "./view/agenda";
export { weekAgenda } from "./view/weekAgenda";
export { milestoneDeadline } from "./view/milestones";
export {
  studyProgress,
  type Forecast,
  type ForecastCause,
  type JourneyStation,
  type Milestone,
  type MilestoneKind,
  type ProgressModule,
  type ProgressSemester,
  type StudyProgress,
} from "./view/progress";
export {
  modelPlanColumns,
  sharedStudySemesters,
  type ModelPlanCell,
  type ModelPlanColumn,
  type OpenEcts,
} from "./view/modelPlan";
export { attemptsExhausted } from "./view/resitDue";
export { examOverview, type ExamOverview, type OverviewPeriod } from "./view/examOverview";
export {
  certificateDeadline,
  examWithdrawal,
  mayHaveExamDate,
  namesExam,
  retakeDeadline,
  withdrawalDeadline,
  type ExamForm,
} from "./regulations/examDates";
export { examProcedureOf, generalPart, studyRulesOf } from "./regulations/registry";
export {
  moduleProcedureOf,
  partProcedures,
  rulesUnder,
  thesisRulesOf,
  type PartProcedure,
} from "./regulations/partRules";
export type {
  ExamProcedure,
  PartAdditional,
  PartAllExamsBy,
  PoValidity,
  RuleSource,
  SourceKind,
  Sourced,
  StudyRules,
  StudyWhen,
} from "./regulations/types";
export { isWorkingDay, publicHolidays, workingDaysFrom } from "./regulations/workingDays";
export { widgetSnapshot, type WidgetDue, type WidgetSession, type WidgetSnapshot } from "./view/widget";
export {
  listedProgramme,
  listedProgrammeOf,
  UNIVERSITY_PROGRAMMES,
  type UniversityProgramme,
} from "./catalog/universityProgrammes";
export { searchProgrammes, type ProgrammeHits } from "./catalog/programmeSearch";
