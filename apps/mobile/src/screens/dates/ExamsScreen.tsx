import {
  stateExamApplications,
  isRegistered,
  moduleProcedureOf,
  moduleScale,
  stateOf,
  type Exam,
  type ExamPeriod,
  type OverviewPeriod,
} from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { openPageLink } from "../../runtime/navigation";
import {
  DenseRow,
  joinParts,
  markValue,
  partRuns,
  RowGroup,
  Screen,
  seasonAction,
  SPACE,
  TONE_TEXT,
  Txt,
  useLayout,
  useOpenedOver,
  useTheme,
} from "../../ui";
import { eventHref } from "../model/events";
import { examLabel } from "../model/moduleNames";
import { planElsewhere } from "../model/planElsewhere";
import { useNow } from "../model/useNow";
import { useRefresh } from "../model/useRefresh";
import { ElsewhereNote } from "../shared/ElsewhereNote";
import { VpnNotice } from "../shared/VpnNotice";
import { almaExamState, almaLeftOver, almaModuleState, examTarget, registeredBy, shownExams } from "./almaEnrollments";
import { AlmaLeftOverGroup } from "./AlmaLeftOverGroup";
import { isRegisteredFor } from "./almaRegistration";
import { examsModel, listsExam, noExamReason } from "./datesModel";
import { decisionDeadlines } from "./decisionDeadlines";
import { DeadlineList } from "./DeadlineList";
import { ExamPeriodCard } from "./ExamPeriodCard";
import { applicationAction, applyDay, ExamRow, examTitle, withStateDates } from "./ExamRow";
import { ExamRulesCard } from "./ExamRulesCard";
import { ExamSeasonCard } from "./ExamSeasonCard";
import { illnessLine, inspectionLine, partRuleLines } from "./examRules";
import { examPills, examReadiness, examRegistration, sharedPill } from "./examState";
import { nextRegistration, registrationChecklist } from "./registrationChecklist";
import { DueRows, NoExams, ToFollowGroup, WithoutDateGroup } from "./UndatedModules";
import { useExamFocus } from "./useExamFocus";
import { withdrawDay } from "./withdrawal";

/**
 * Prüfungen: the exam season as a timeline under what it asks next (registration windows, exam periods, exams, today), while a
 * registration window is coming up or open its checklist under it (`RegistrationBlock`), the season's dated decisions ("Fristen"),
 * the exams and interim tests outside the periods with the state exams' applications under "Demnächst", then a card per exam period with its days, pins and exam rows, the modules still
 * without a date, those examined without one, and this semester's written exams. Each exam row says registration, attempt and how ready the student is, the last day to
 * withdraw and a failed module's retake semester; each period what to do when ill, the past exams when the inspection comes,
 * a row to the Prüfungsamt and the lecture halls on Kontakte & Orte (Obsidian's "Klausurräume → Kontakte & Links"), and the folded
 * "Regeln" at the end what the general part says, each line with its paragraphs. One column and one order on every device. An
 * exam row opens its details in place (`ExamDetails`); a link to an exam from elsewhere opens it here (`useExamFocus`).
 */
export function ExamsScreen() {
  const { study, plan, learning, enrollments } = useSnapshotSelector(
    (s) => ({ study: s.study, plan: s.plan, learning: s.learning, enrollments: s.enrollments }),
    shallowEqual,
  );
  const { today } = useNow();
  const { pad } = useLayout();
  const { colors, categories } = useTheme();
  const refresh = useRefresh();
  const elsewhere = useMemo(() => planElsewhere(study.catalog), [study.catalog]);
  const model = useMemo(() => examsModel(study, today), [study, today]);
  const { overview, season, procedures } = model;
  const focus = useExamFocus();
  // Opened from Heute at an exam far down the page: the head with the way back stays in sight.
  const over = useOpenedOver();
  // A pin or a checklist row opens its exam's row; an exam the page doesn't list as a row keeps its page.
  const openExam = (id: string) => (listsExam(model, id) ? focus.show(id) : router.push(eventHref(id)));
  const checklist = useMemo(
    () => registrationChecklist(study, overview, today, enrollments),
    [study, overview, today, enrollments],
  );
  const leftOver = useMemo(
    () => almaLeftOver(shownExams(overview, model.past), enrollments),
    [overview, model.past, enrollments],
  );
  /** What Alma's page "Belegungen" says about an exam, in its period where it has one. */
  const almaOf = (exam: Exam, period: ExamPeriod | null) => {
    const target = examTarget(exam, period);
    return target ? almaExamState(target, enrollments, study.catalog) : null;
  };
  const here = (codes: readonly string[]) => (elsewhere.exams ? [] : codes);
  const applications = stateExamApplications(study, today);
  /** What it says about a module of this semester without a date. */
  const almaOfModule = (code: string) => almaModuleState(code, enrollments, study.catalog, today);

  /** The exam rules of an exam's module: its part's in a degree made of parts. */
  const procedureOf = (exam: Exam) => moduleProcedureOf(study.catalog, exam.moduleCode);
  const rowOf = (exam: Exam, period: ExamPeriod | null) => {
    const state = exam.moduleCode ? stateOf(study.modules, exam.moduleCode) : undefined;
    const window = overview.registrationOf[exam.event.id] ?? null;
    const own = period ? overview.periods.find((p) => p.period === period)?.registration : null;
    const registration = examRegistration(exam, window, almaOf(exam, period));
    const result = model.results.get(exam.event.id);
    const title = examTitle(exam, study.catalog);
    const procedure = procedureOf(exam);
    return {
      exam,
      title,
      registration,
      showWindow: window !== own,
      readiness:
        exam.moduleCode && !exam.interimTest ? examReadiness(exam.moduleCode, plan.modules, learning.decks) : null,
      result,
      grade:
        state?.grade !== undefined && exam.moduleCode
          ? markValue(state.grade, moduleScale(study.catalog, exam.moduleCode))
          : undefined,
      pills: examPills(
        exam,
        title,
        registration,
        result,
        exam.interimTest ? undefined : state?.attempt,
        procedure?.retake.maxAttempts,
      ),
      inResitGroup: period?.sitting === "resit",
      applyBy: applyDay(exam, overview, applications),
      withdrawBy: withdrawDay(procedure, study.catalog, exam, registration.registered, today),
      retakeBy:
        (!exam.interimTest &&
          exam.moduleCode &&
          (exam.open || result === "failed") &&
          model.retakeBy.get(exam.moduleCode)) ||
        null,
    };
  };
  /** The rows of one group; a state every row carries goes to the group's header instead, as a coloured word. */
  const group = (exams: readonly Exam[], period: ExamPeriod | null) => {
    const rows = exams.map((exam) => rowOf(exam, period));
    const shared = sharedPill(rows.map((r) => r.pills));
    const views = rows.map((r) => (
      <ExamRow
        key={r.exam.event.id}
        {...r}
        today={today}
        pills={shared ? r.pills.filter((p) => p.label !== shared.label) : r.pills}
        focus={{ open: focus.isOpen(r.exam.event.id), onToggle: focus.toggle, place: focus.place }}
      />
    ));
    const header = shared ? (
      <Txt variant="meta" tone={TONE_TEXT[shared.tone]} weight="semibold">
        {shared.label}
      </Txt>
    ) : undefined;
    // An exam still to register for (or none of the student's in it): its period's open window offers Alma.
    const missing = rows.some((r) => r.exam.open && !r.exam.interimTest && !r.registration.registered);
    return { rows, views, shared, header, missing, unregistered: rows.length === 0 || missing };
  };
  /** Before its exams what to do when ill, once they are written when the inspection comes: each exam by its own part's rules. */
  const periodRules = (entry: OverviewPeriod) => {
    const exams = entry.exams.filter((e) => !e.interimTest);
    const open = exams.filter((e) => e.open);
    if (open.length) return partRuleLines(procedures, open.map(procedureOf), illnessLine);
    return partRuleLines(procedures, exams.filter((e) => e.date < today).map(procedureOf), inspectionLine);
  };
  const semesterList = [...new Set(overview.periods.map((p) => p.period.semester))];

  const nothing = !season && applications.length === 0 && overview.undated.length === 0 && model.past.length === 0;
  const unplanned = noExamReason(model, study) === "unplanned";
  const outside = group(overview.outsidePeriods, null);
  const coming = withStateDates(outside.rows, outside.views, study, today);
  const before = coming.length ? (
    <RowGroup label="Demnächst" accessory={coming.length > outside.rows.length ? undefined : outside.header}>
      {coming}
    </RowGroup>
  ) : null;
  // Every shown period has its card, also one without exams of the student's (its days and registration window, as Obsidian).
  const periods = overview.periods.map((entry) => {
    const rows = group(entry.exams, entry.period);
    const phase = entry.registration?.phase;
    const { period } = entry;
    const almaIn = (code: string) =>
      almaExamState({ code, semester: period.semester, period }, enrollments, study.catalog);
    const due = entry.due.length ? (
      <DueRows codes={entry.due} period={period} phase={phase} study={study} almaOf={almaIn} />
    ) : null;
    const dueMissing = entry.due.some(
      (code) => !registeredBy(almaIn(code), isRegisteredFor(stateOf(study.modules, code), period.sitting)),
    );
    return (
      <ExamPeriodCard
        key={`${entry.period.semester}-${entry.period.sitting}-${entry.period.start}`}
        entry={entry}
        today={today}
        catalog={study.catalog}
        shared={rows.shared}
        showSemester={semesterList.length > 1}
        // The checklist above offers Alma for its window; the card doesn't again.
        unregistered={(rows.unregistered || entry.due.length > 0) && checklist?.entry !== entry}
        late={phase === "closed" && (rows.missing || dueMissing)}
        rules={periodRules(entry)}
        onOpenExam={openExam}
      >
        {entry.exams.length || due ? (
          <View style={[styles.rows, { borderTopColor: colors.border }]}>
            <RowGroup bare>
              {rows.views}
              {due}
            </RowGroup>
          </View>
        ) : null}
      </ExamPeriodCard>
    );
  });
  const written = group(model.past, null);
  const inspections = partRuleLines(procedures, model.past.map(procedureOf), inspectionLine);
  const past = model.past.length ? (
    <View style={styles.cards}>
      <RowGroup label="Vergangen" accessory={written.header}>
        {written.views}
      </RowGroup>
      {inspections.map((inspection) => {
        const [inspectionText, inspectionBasis] = partRuns([inspection.text, inspection.basis]);
        return (
          <Txt key={inspection.text} variant="meta" tone="muted" style={{ paddingHorizontal: pad }}>
            {inspectionText}
            {inspectionBasis ? (
              <Txt variant="meta" tone="muted">
                {inspectionBasis}
              </Txt>
            ) : null}
          </Txt>
        );
      })}
    </View>
  ) : null;

  // What the season asks next: a period's registration counts while an exam of the student's in it still needs it. The checklist's
  // period counts every module it lists, the ones still without a date too, by the window they register in.
  const next = checklist && nextRegistration(checklist);
  const action = season
    ? (applicationAction(applications, season.next, today) ??
      seasonAction(
        overview.periods.map((entry) => ({
          period: entry.period,
          registration: (checklist?.entry === entry && next?.window) || entry.registration,
          unregistered:
            checklist?.entry === entry
              ? (next?.unregistered ?? 0)
              : group(entry.exams, entry.period).rows.filter(
                  (r) => r.exam.open && !r.exam.interimTest && !r.registration.registered,
                ).length,
        })),
        season.next,
        (exam) => examLabel(study.catalog, exam),
        today,
      ))
    : null;
  const semesters = joinParts(...semesterList);
  const deadlines = decisionDeadlines({
    overview,
    procedureOf,
    today,
    registered: isRegistered,
    withdrawBy: (exam) => withdrawDay(procedureOf(exam), study.catalog, exam, isRegistered(exam), today),
  });
  // The checklist is the season card's own part (one card for what the season asks: never a second one saying the same).
  const timeline = season ? (
    <ExamSeasonCard
      season={season}
      action={action}
      semester={semesterList.length === 1 ? semesters : null}
      showSemester={semesterList.length > 1}
      checklist={checklist}
      catalog={study.catalog}
      today={today}
      onOpenExam={openExam}
    />
  ) : null;

  return (
    <Screen {...refresh} head={{ title: "Prüfungen" }} pinned={over} {...focus.page}>
      {/* As on Termine: while ILIAS or Alma are closed to this network, it says why the page shows their last state. */}
      <VpnNotice />
      <ElsewhereNote place="exams" />
      {(nothing || unplanned) && !elsewhere.exams ? <NoExams unplanned={unplanned} /> : null}
      {timeline}
      <DeadlineList deadlines={deadlines} catalog={study.catalog} today={today} />
      <AlmaLeftOverGroup items={leftOver} today={today} />
      {/* One column on every device (Philip, 11.11.: no split pages on the iPad) and one order (review O1: the iPad had the
          periods first, the iPhone "Demnächst"): the nearest dates first, then the periods. */}
      {before}
      {periods}
      {/* No date will follow here for what the faculty's own portal holds. */}
      <ToFollowGroup codes={here(overview.dateToFollow)} study={study} today={today} almaOf={almaOfModule} />
      <WithoutDateGroup codes={here(overview.withoutDate)} study={study} almaOf={almaOfModule} />
      {past}
      {nothing ? null : (
        <RowGroup>
          <DenseRow
            // "Prüfungsamt" is too short for the hyphenation patterns, and wider than a phone's column at large text sizes.
            title={"Prüfungs\u00adamt und Hörsäle"}
            block={{ symbol: "person.2", color: categories.neutral }}
            meta="Kontakte & Orte"
            end={{ kind: "chevron" }}
            onPress={() => openPageLink("/kontakte")}
          />
        </RowGroup>
      )}
      {/* One card per general part: a degree's parts may follow different ones, each named by its parts. */}
      {procedures.map((entry) => (
        <ExamRulesCard
          key={entry.procedure.id}
          procedure={entry.procedure}
          parts={entry.parts}
          catalog={study.catalog}
        />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  rows: { borderTopWidth: StyleSheet.hairlineWidth },
  cards: { gap: SPACE.s },
});
