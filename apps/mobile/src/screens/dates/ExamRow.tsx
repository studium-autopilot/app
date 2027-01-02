import {
  isStateExamDate,
  oralExamWeeks,
  stateExamApplications,
  type Exam,
  type ExamOverview,
  type IsoDate,
  type ProgrammeCatalog,
  type SemesterName,
  type StudyData,
  type StudyEvent,
} from "@studium-autopilot/core";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { View, type HostInstance } from "react-native";
import { eventHref, eventTitle, examSittingLabel, weeksText } from "../model/events";
import { moduleLabel } from "../model/modules";
import {
  count,
  DenseRow,
  distance,
  endsSoon,
  guessState,
  joinParts,
  percent,
  PLAN_STATUS_LABEL,
  PLAN_STATUS_TONE,
  type RowState,
  shortDate,
  timeRange,
  useKindColour,
} from "../../ui";
import { semesterShort } from "../study/journeyModel";
import { useOpenExam } from "./useOpenExam";
import { withdrawText } from "./withdrawal";
import { ExamDetails } from "./ExamDetails";
import { examRowView } from "./examRowTap";
import {
  examPlace,
  resultOpen,
  type ExamRegistration,
  type ExamResult,
  type Readiness,
  type StatePill,
} from "./examState";

/**
 * An exam's row title: the module as code and short name, held together so the code never stands alone on a line ("B180
 * Jahresabschluss"); an interim test, or an exam without a module, as its event is titled ("Zwischentest 1 S100 Mathe").
 */
export function examTitle(exam: Exam, catalog: ProgrammeCatalog): string {
  if (exam.interimTest || !exam.moduleCode || isStateExamDate(exam.event)) return exam.event.title;
  return moduleLabel(catalog, exam.moduleCode).replace(" ", "\u00a0");
}

export interface ExamRowProps {
  exam: Exam;
  title: string;
  today: IsoDate;
  /** `examPills`, without one its whole group shares (that one is in the group's header). */
  pills: readonly StatePill[];
  registration: ExamRegistration;
  /** Say the registration window in the meta line (not where the period card's header says it for every row). */
  showWindow: boolean;
  readiness: Readiness | null;
  result: ExamResult | undefined;
  /** A passed module's grade as its scale writes it (`markValue`). */
  grade: string | undefined;
  /** The row stands in the Nachholtermin's card: only an exam of the other sitting names its sitting. */
  inResitGroup: boolean;
  /** The last day to apply for a state exam the student hasn't applied for yet (`applyDay`). */
  applyBy?: IsoDate | null;
  /** The last day to withdraw without a reason, while it is still ahead. */
  withdrawBy: IsoDate | null;
  /** A failed module's latest semester for the retake. */
  retakeBy: SemesterName | null;
  /**
   * On Prüfungen, the row opens in place (`useExamFocus`): whether it is open, the tap, and its view for the page to scroll to it.
   * Elsewhere (Heute) a tap opens Prüfungen at the row.
   */
  focus?: { open: boolean; onToggle: (id: string) => void; place: ExamRowPlace };
}

/** A row's view as Prüfungen scrolls to it; laid out again whenever it opens or closes. */
export interface ExamRowPlace {
  ref: (id: string, view: HostInstance | null) => void;
  laidOut: (id: string) => void;
}

/**
 * One exam as a dense row (about 48 pt), led by its day in the kind's colour (exam, interim test in the teaching colour). The
 * states as coloured words first: result or registration ("noch anmelden" while a window the card doesn't name is open, amber in
 * its last week), attempt, "geschätzt", the study plan's state; then distance · time · room · sitting where it differs from the
 * card · that window ("Anmeldung bis Mo 18.01.", "ab …", "vorbei"; a state exam's "Antrag bis So 10.01.") · the last day
 * to withdraw · a failed module's latest retake semester · share understood · cards due. Passed: the grade on the right. A tap
 * opens the details under it (the exam has no page of its own, Philip, 16.12.); closed and written without a result, the
 * module's status (`examRowView`).
 */
export function ExamRow({
  exam,
  title,
  today,
  pills,
  registration,
  showWindow,
  readiness,
  result,
  grade: mark,
  inResitGroup,
  applyBy,
  withdrawBy,
  retakeBy,
  focus,
}: ExamRowProps) {
  const kindColour = useKindColour();
  const openExam = useOpenExam();
  const label = examSittingLabel(exam.event);
  const sitting = label && !exam.interimTest && (label === "Nachholtermin") !== inResitGroup ? label : null;
  const window = registration.window;
  const pending = showWindow && window && !registration.registered && exam.open;
  const windowText = pending
    ? window.phase === "open" && window.until
      ? `Anmeldung bis ${shortDate(window.until, today)}`
      : window.phase === "upcoming" && window.from
        ? `Anmeldung ab ${shortDate(window.from, today)}`
        : window.phase === "closed"
          ? "Anmeldung vorbei"
          : null
    : null;
  const windowSoon = Boolean(
    pending && window?.phase === "open" && window.until !== undefined && endsSoon(window.until, today),
  );
  // Outside the periods (and for an exam's own window) no card says it: the row says whether the student still has to register.
  const toRegister = pending && window.phase === "open" && !registration.missing && !exam.interimTest;
  const ready = exam.open ? readiness : null;
  const gradeDue = resultOpen(exam, registration, result) && exam.moduleCode !== undefined;
  const states: RowState[] = [
    ...pills,
    ...[guessState(exam)].filter((state) => state !== null),
    ...(toRegister ? [{ label: "noch anmelden", tone: windowSoon ? ("warn" as const) : ("neutral" as const) }] : []),
    ...(applyBy
      ? [{ label: "noch beantragen", tone: endsSoon(applyBy, today) ? ("warn" as const) : ("neutral" as const) }]
      : []),
    ...(ready?.status ? [{ label: PLAN_STATUS_LABEL[ready.status], tone: PLAN_STATUS_TONE[ready.status] }] : []),
  ];
  const meta = joinParts(
    gradeDue ? "Note eintragen" : null,
    exam.date >= today ? distance(exam.date, today) : null,
    timeRange(exam.startMinute, exam.event.endMinute),
    examPlace(exam.event.place),
    sitting,
    windowText,
    applyBy ? `Antrag bis ${shortDate(applyBy, today)}` : null,
    withdrawBy ? withdrawText(withdrawBy, today) : null,
    retakeBy ? `Wiederholung spätestens im ${semesterShort(retakeBy)}` : null,
    ready && ready.understood !== null ? `${percent(ready.understood)} verstanden` : null,
    ready?.cards ? `${count(ready.cards, "Karte", "Karten")} fällig` : null,
  );
  const id = exam.event.id;
  const view = examRowView({ gradeDue, onPage: focus !== undefined, open: Boolean(focus?.open) });
  const enterGrade = () => router.push({ pathname: "/modulstatus", params: { code: exam.moduleCode ?? "" } });
  const press = () => {
    if (view.tap === "grade") enterGrade();
    else if (view.tap === "link") openExam(id);
    else focus?.onToggle(id);
  };
  return (
    <View
      ref={focus ? (view) => focus.place.ref(id, view) : undefined}
      onLayout={focus ? () => focus.place.laidOut(id) : undefined}
    >
      <DenseRow
        title={title}
        titleLines={view.details ? undefined : 3}
        date={{ date: exam.date, color: kindColour(exam.interimTest ? "uni" : "exam") }}
        states={states}
        // No cap on the meta's lines: readiness and the last day to withdraw live only here.
        meta={meta}
        value={result === "passed" ? mark : undefined}
        end={view.disclosure ? { kind: "disclosure", open: view.details } : undefined}
        // Written without a result: the grade goes on the module's status, where "Note eintragen" leads.
        onPress={press}
      />
      {view.details ? <ExamDetails event={exam.event} onGrade={gradeDue ? enterGrade : undefined} /> : null}
    </View>
  );
}

/** The weeks of an oral state exam, whose day the office names later; its page says so. */
function OralWeeksRow({ event, today }: { event: StudyEvent; today: IsoDate }) {
  const kindColour = useKindColour();
  return (
    <DenseRow
      title={eventTitle(event)}
      date={{ date: event.start, color: kindColour("exam") }}
      meta={weeksText(event, today)}
      end={{ kind: "chevron" }}
      onPress={() => router.push(eventHref(event.id))}
    />
  );
}

/** The last day to apply for a state exam, led by it in the deadline's colour; its page says where the application goes. */
function ApplicationRow({ event, today }: { event: StudyEvent; today: IsoDate }) {
  const kindColour = useKindColour();
  const soon = endsSoon(event.start, today);
  return (
    <DenseRow
      title={eventTitle(event)}
      date={{ date: event.start, color: kindColour("deadline") }}
      states={soon ? [{ label: distance(event.start, today), tone: "warn" }] : []}
      meta={soon ? "" : distance(event.start, today)}
      end={{ kind: "chevron" }}
      onPress={() => router.push(eventHref(event.id))}
    />
  );
}

/**
 * The last day to apply for the state exam this exam opens: on its first paper only, and only by the application for the same
 * sitting. Past the day for this one, the next application is for a later exam.
 */
export function applyDay(
  exam: Exam,
  { outsidePeriods, periods }: Pick<ExamOverview, "outsidePeriods" | "periods">,
  applications: readonly StudyEvent[],
): IsoDate | null {
  const same = (event: StudyEvent) =>
    event.moduleCode === exam.moduleCode && event.semester !== undefined && event.semester === exam.event.semester;
  const first = [...outsidePeriods, ...periods.flatMap((p) => p.exams)].find((other) => same(other.event));
  return (first === exam && applications.find(same)?.start) || null;
}

/** What the season asks next where it is a state exam's application: due before the next exam, it comes first. */
export function applicationAction(
  [due]: readonly StudyEvent[],
  next: Exam | null,
  today: IsoDate,
): { text: string; warn: boolean } | null {
  if (!due || (next && next.date <= due.start)) return null;
  return { text: `${eventTitle(due)} ${distance(due.start, today)}`, warn: endsSoon(due.start, today) };
}

/** The exams' rows with the state exams' oral weeks (`oralExamWeeks`) and applications (`stateExamApplications`) among them, by day. */
export function withStateDates(
  rows: readonly { exam: Exam }[],
  views: readonly ReactNode[],
  study: StudyData,
  today: IsoDate,
): ReactNode[] {
  return [
    ...rows.map(({ exam }, i) => ({ date: exam.date, view: views[i] })),
    ...oralExamWeeks(study, today).map((event) => ({
      date: event.start,
      view: <OralWeeksRow key={event.id} event={event} today={today} />,
    })),
    ...stateExamApplications(study, today).map((event) => ({
      date: event.start,
      view: <ApplicationRow key={event.id} event={event} today={today} />,
    })),
  ]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ view }) => view);
}
