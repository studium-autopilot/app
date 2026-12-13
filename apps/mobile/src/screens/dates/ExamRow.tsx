import { type Exam, type IsoDate, type ProgrammeCatalog, type SemesterName } from "@studium-autopilot/core";
import { router } from "expo-router";
import { DenseRow, type RowState } from "../../ui/DenseRow";
import { useKindColour } from "../../ui/EventChip";
import { count, distance, joinParts, percent, shortDate, timeRange } from "../../ui/format";
import { endsSoon, PLAN_STATUS_LABEL, PLAN_STATUS_TONE } from "../../ui/labels";
import { eventHref, examSittingLabel } from "../model/events";
import { moduleLabel } from "../model/modules";
import { guessState } from "../../ui/unofficial";
import { semesterShort } from "../study/journeyModel";
import { withdrawText } from "./withdrawal";
import { examPlace, resultOpen, type ExamRegistration, type ExamResult, type Readiness, type StatePill } from "./examState";

/**
 * An exam's row title: the module as code and short name, held together so the code never stands alone on a line ("B180
 * Jahresabschluss"); an interim test, or an exam without a module, as its event is titled ("Zwischentest 1 S100 Mathe").
 */
export function examTitle(exam: Exam, catalog: ProgrammeCatalog): string {
  if (exam.interimTest || !exam.moduleCode) return exam.event.title;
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
  /** The last day to withdraw without a reason, while it is still ahead. */
  withdrawBy: IsoDate | null;
  /** A failed module's latest semester for the retake. */
  retakeBy: SemesterName | null;
}

/**
 * One exam as a dense row (about 48 pt), led by its day in the kind's colour (exam, interim test in the teaching colour). The
 * states as coloured words first: result or registration ("noch anmelden" while a window the card doesn't name is open, amber in
 * its last week), attempt, "geschätzt", the study plan's state; then distance · time · room · sitting where it differs from the
 * card · that window ("Anmeldung bis Mo 18.01.", "ab …", "vorbei") · the last day
 * to withdraw · a failed module's latest retake semester · share understood · cards due. Passed: the grade on the right. Opens
 * the event.
 */
export function ExamRow({ exam, title, today, pills, registration, showWindow, readiness, result, grade: mark, inResitGroup, withdrawBy, retakeBy }: ExamRowProps) {
  const kindColour = useKindColour();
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
  const windowSoon = Boolean(pending && window?.phase === "open" && window.until !== undefined && endsSoon(window.until, today));
  // Outside the periods (and for an exam's own window) no card says it: the row says whether the student still has to register.
  const toRegister = pending && window.phase === "open" && !registration.missing && !exam.interimTest;
  const ready = exam.open ? readiness : null;
  const gradeDue = resultOpen(exam, registration, result) && exam.moduleCode !== undefined;
  const states: RowState[] = [
    ...pills,
    ...[guessState(exam)].filter((state) => state !== null),
    ...(toRegister ? [{ label: "noch anmelden", tone: windowSoon ? ("warn" as const) : ("neutral" as const) }] : []),
    ...(ready?.status ? [{ label: PLAN_STATUS_LABEL[ready.status], tone: PLAN_STATUS_TONE[ready.status] }] : []),
  ];
  const meta = joinParts(
    gradeDue ? "Note eintragen" : null,
    exam.date >= today ? distance(exam.date, today) : null,
    timeRange(exam.startMinute, exam.event.endMinute),
    examPlace(exam.event.place),
    sitting,
    windowText,
    withdrawBy ? withdrawText(withdrawBy, today) : null,
    retakeBy ? `Wiederholung spätestens im ${semesterShort(retakeBy)}` : null,
    ready && ready.understood !== null ? `${percent(ready.understood)} verstanden` : null,
    ready?.cards ? `${count(ready.cards, "Karte", "Karten")} fällig` : null,
  );
  return (
    <DenseRow
      title={title}
      titleLines={3}
      date={{ date: exam.date, color: kindColour(exam.interimTest ? "uni" : "exam") }}
      states={states}
      // No cap on the meta's lines: readiness and the last day to withdraw live only here, not on the event the row opens.
      meta={meta}
      value={result === "passed" ? mark : undefined}
      // Written without a result: the grade goes on the module's status, where "Note eintragen" leads.
      onPress={() => router.push(gradeDue ? { pathname: "/modulstatus", params: { code: exam.moduleCode ?? "" } } : eventHref(exam.event.id))}
    />
  );
}
