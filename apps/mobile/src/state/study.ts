/**
 * The study-data action contract (`store.ts`): profile, onboarding, module status, own courses, events, timetable groups/series,
 * interests, to-dos, and timetable change acknowledgements.
 */
import type {
  EventTopic,
  IsoDate,
  ModuleCode,
  ModuleState,
  OwnCourse,
  ProgrammeFamily,
  ProgrammeId,
  SemesterName,
  StudyEvent,
  StudyProfile,
  SuggestionInput,
  SuggestionResult,
  TrackId,
} from "@studium-autopilot/core";

export interface OwnEventInput {
  title: string;
  category: Extract<StudyEvent["category"], "deadline" | "exam" | "event">;
  moduleCode?: ModuleCode;
  start: IsoDate;
  startMinute?: number;
  endMinute?: number;
  place?: string;
  note?: string;
}

/** A Variante the student answered, with the catalog id (PO or composed degree) it was answered for: another one asks its own. */
export interface AnsweredTrack {
  id: TrackId;
  of: ProgrammeId;
}

export interface StudyActions {
  /** The first start's last answers: writes study start + track and kicks off the initial refresh. */
  completeOnboarding(input: { studyStart: SemesterName; track: "open" | AnsweredTrack }): Promise<void>;
  /** The student's edit of the fields `patch` names (`undefined` clears one), also the programme. */
  updateProfile(patch: Partial<StudyProfile>): Promise<void>;
  /** The Prüfungsordnung row's choice: dropped when the stored programme or start no longer allows it. */
  choosePo(po: ProgrammeId): Promise<void>;
  /**
   * The Prüfungsordnung row's choice for a part of a composed degree (`partIndex`): dropped when that part is no longer of the
   * PO's family or the stored start no longer allows it.
   */
  choosePartPo(partIndex: number, po: ProgrammeId): Promise<void>;
  /** Einstellungen › Studiengang: a programme family picked. */
  chooseFamily(family: ProgrammeFamily): Promise<void>;
  /** The picker's part step (Einstellungen): the degree's parts, dropped when the stored programme is no longer `head`. */
  chooseParts(head: ProgrammeId, parts: readonly ProgrammeId[]): Promise<void>;
  /** An answer of the first start: as `updateProfile`, but another device's synced profile wins over it. */
  answerFirstStart(patch: Partial<StudyProfile>): Promise<void>;
  /** The first start's study start moved from `from` to `to`: keeps the stored PO aligned inside the write. */
  followFirstStart(from: SemesterName, to: SemesterName): Promise<void>;
  /** "Fehlt etwas?": sends one request with the app version. */
  sendSuggestion(input: Omit<SuggestionInput, "appVersion">): Promise<SuggestionResult>;
  /** "Mein Studiengang fehlt": stores and sends the requested programme name. */
  askForProgramme(programme: string): Promise<void>;
  setModuleState(code: ModuleCode, patch: Partial<Omit<ModuleState, "code">>): Promise<void>;
  /** Adds a course the student enters for an `own` block (id null) or replaces one; resolves to its id. */
  saveOwnCourse(id: string | null, input: Omit<OwnCourse, "id">): Promise<string>;
  deleteOwnCourse(id: string): Promise<void>;
  setEventState(eventId: string, patch: { done?: boolean; hidden?: boolean; note?: string | null }): Promise<void>;
  addOwnEvent(input: OwnEventInput): Promise<string>;
  updateOwnEvent(id: string, input: OwnEventInput): Promise<void>;
  deleteOwnEvent(id: string): Promise<void>;
  setSeriesHidden(seriesId: string, hidden: boolean): Promise<void>;
  followGroup(groupId: string, follows: boolean): Promise<void>;
  hideTopic(topic: EventTopic, hidden: boolean): Promise<void>;
  /**
   * The student's exercise or tutorial group of a course (`CourseGroups.key`); null forgets the choice. `ilias`: the group ILIAS
   * names, which the choice corrects.
   */
  chooseGroup(courseKey: string, seriesId: string | null, ilias: string | null): Promise<void>;
  addTodo(input: { text: string; moduleCode?: ModuleCode; due?: IsoDate }): Promise<void>;
  setTodoDone(id: string, done: boolean): Promise<void>;
  deleteTodo(id: string): Promise<void>;
  /** The student left Änderungen: the timetable's changes it showed (`SessionChange.id`) are seen. */
  markTimetableChangesSeen(ids: readonly string[]): Promise<void>;
}
