import { moduleProcedureOf, moduleScale, stateOf, type Exam, type ExamPeriod, type OverviewPeriod } from "@studium-autopilot/core";
import { router } from "expo-router";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { useSnapshot } from "../../state/store";
import { Card } from "../../ui/Card";
import { DenseRow } from "../../ui/DenseRow";
import { EmptyState } from "../../ui/EmptyState";
import { ExamSeasonTimeline } from "../../ui/ExamSeasonTimeline";
import { joinParts, partRuns } from "../../ui/format";
import { markValue } from "../../ui/gradeText";
import { openPageLink } from "../../ui/navigation";
import { RowGroup } from "../../ui/RowGroup";
import { Screen } from "../../ui/Screen";
import { seasonAction } from "../../ui/seasonAction";
import { TONE_TEXT } from "../../ui/labels";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { eventHref } from "../model/events";
import { moduleLabel } from "../model/modules";
import { useNow } from "../model/useNow";
import { useRefresh } from "../model/useRefresh";
import { VpnNotice } from "../shared/VpnNotice";
import { almaExamState, almaLeftOver, almaRegisteredIn, examTarget, seasonTargets } from "./almaEnrollments";
import { AlmaLeftOverGroup } from "./AlmaLeftOverGroup";
import { isRegisteredFor } from "./almaRegistration";
import { examsModel, listsExam } from "./datesModel";
import { decisionDeadlines } from "./decisionDeadlines";
import { DeadlineList } from "./DeadlineList";
import { ExamPeriodCard } from "./ExamPeriodCard";
import { ExamRow, examTitle } from "./ExamRow";
import { ExamRulesCard } from "./ExamRulesCard";
import { illnessLine, inspectionLine, partRuleLines } from "./examRules";
import { examPills, examReadiness, examRegistration, sharedPill } from "./examState";
import { RegistrationBlock } from "./RegistrationBlock";
import { registrationChecklist } from "./registrationChecklist";
import { DueRows, ToFollowGroup } from "./UndatedModules";
import { useExamFocus } from "./useExamFocus";
import { withdrawDay } from "./withdrawal";

/**
 * Prüfungen: the exam season as a timeline under what it asks next (registration windows, exam periods, exams, today), while a
 * registration window is coming up or open its checklist under it (`RegistrationBlock`), the season's dated decisions ("Fristen"),
 * the exams and interim tests outside the periods under "Demnächst", then a card per exam period with its days, pins and exam rows, the modules still
 * without a date, and this semester's written exams. Each exam row says registration, attempt and how ready the student is, the last day to
 * withdraw and a failed module's retake semester; each period what to do when ill, the past exams when the inspection comes,
 * a row to the Prüfungsamt and the lecture halls on Kontakte & Orte (Obsidian's "Klausurräume → Kontakte & Links"), and the folded
 * "Regeln" at the end what the general part says, each line with its paragraphs. One column and one order on every device. An
 * exam row opens its details in place (`ExamDetails`); a link to an exam from elsewhere opens it here (`useExamFocus`).
 */
export function ExamsScreen() {
  const { study, plan, learning, enrollments } = useSnapshot();
  const { today } = useNow();
  const { pad } = useLayout();
  const { colors, categories } = useTheme();
  const refresh = useRefresh();
  const model = useMemo(() => examsModel(study, today), [study, today]);
  const { overview, season, procedures } = model;
  const focus = useExamFocus();
  // A pin or a checklist row opens its exam's row; an exam the page doesn't list as a row keeps its page.
  const openExam = (id: string) => (listsExam(model, id) ? focus.show(id) : router.push(eventHref(id)));
  const checklist = useMemo(() => registrationChecklist(study, overview, today, enrollments), [study, overview, today, enrollments]);
  const leftOver = useMemo(
    () => almaLeftOver(seasonTargets(overview, model.past), enrollments, study.catalog),
    [overview, model.past, enrollments, study.catalog],
  );
  /** What Alma's page "Belegungen" says about an exam, in its period where it has one. */
  const almaOf = (exam: Exam, period: ExamPeriod | null) => {
    const target = examTarget(exam, period);
    return target ? almaExamState(target, enrollments, study.catalog) : null;
  };
  /** "Termin folgt" is the Haupttermin's: registered where Alma lists the module in a main period. */
  const toFollowAlma = (code: string) =>
    overview.periods.some((p) => p.period.sitting === "main" && almaRegisteredIn(code, p.period, enrollments, study.catalog));
  const registeredNow = (exam: Exam) =>
    exam.moduleStatus === "registered" || almaOf(exam, overview.periods.find((p) => p.exams.includes(exam))?.period ?? null)?.kind === "registered";

  /** The exam rules of an exam's module: its part's in a degree made of parts. */
  const procedureOf = (exam: Exam) => moduleProcedureOf(study.catalog, exam.moduleCode);
  const rowOf = (exam: Exam, period: ExamPeriod | null) => {
    const state = exam.moduleCode ? stateOf(study.modules, exam.moduleCode) : undefined;
    const window = overview.registrationOf[exam.event.id] ?? null;
    const own = period ? overview.periods.find((p) => p.period === period)?.registration : null;
    const registration = examRegistration(exam, window, almaOf(exam, period));
    const result = model.results.get(exam.event.id);
    const title = examTitle(exam, study.catalog);
    return {
      exam,
      title,
      registration,
      showWindow: window !== own,
      readiness: exam.moduleCode && !exam.interimTest ? examReadiness(exam.moduleCode, plan.modules, learning.decks) : null,
      result,
      grade: state?.grade !== undefined && exam.moduleCode ? markValue(state.grade, moduleScale(study.catalog, exam.moduleCode)) : undefined,
      pills: examPills(exam, title, registration, result, exam.interimTest ? undefined : state?.attempt),
      inResitGroup: period?.sitting === "resit",
      withdrawBy: withdrawDay(procedureOf(exam), study.catalog, exam, registration.registered, today),
      retakeBy: (!exam.interimTest && exam.moduleCode && (exam.open || result === "failed") && model.retakeBy.get(exam.moduleCode)) || null,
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
      <Txt variant="meta" tone={TONE_TEXT[shared.tone]} style={styles.word}>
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

  const nothing = !season && overview.dateToFollow.length === 0 && model.past.length === 0;
  const outside = group(overview.outsidePeriods, null);
  const before = overview.outsidePeriods.length ? (
    <RowGroup key="outside" label="Demnächst" accessory={outside.header}>
      {outside.views}
    </RowGroup>
  ) : null;
  // Every shown period has its card, also one without exams of the student's (its days and registration window, as Obsidian).
  const periods = overview.periods.map((entry) => {
      const rows = group(entry.exams, entry.period);
      const phase = entry.registration?.phase;
      const almaOn = (code: string) => almaRegisteredIn(code, entry.period, enrollments, study.catalog);
      const due = entry.due.length ? <DueRows codes={entry.due} period={entry.period} phase={phase} study={study} almaOn={almaOn} /> : null;
      const dueMissing = entry.due.some((code) => !isRegisteredFor(stateOf(study.modules, code), entry.period.sitting) && !almaOn(code));
      return (
        <ExamPeriodCard
          key={`${entry.period.semester}-${entry.period.sitting}`}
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
            {inspectionBasis ? <Txt variant="meta" tone="muted">{inspectionBasis}</Txt> : null}
          </Txt>
        );
      })}
    </View>
  ) : null;

  // What the season asks next: a period's registration counts while an exam of the student's in it still needs it.
  const action = season
    ? seasonAction(
        overview.periods.map((entry) => ({
          period: entry.period,
          registration: entry.registration,
          // The checklist's period counts every module it lists, the ones still without a date too.
          unregistered:
            checklist?.entry === entry
              ? checklist.items.filter((item) => !item.on).length
              : group(entry.exams, entry.period).rows.filter((r) => r.exam.open && !r.exam.interimTest && !r.registration.registered).length,
        })),
        season.next,
        (exam) => (exam.moduleCode ? moduleLabel(study.catalog, exam.moduleCode) : exam.event.title),
        today,
      )
    : null;
  const semesters = joinParts(...semesterList);
  const deadlines = decisionDeadlines({
    overview,
    procedureOf,
    today,
    registered: registeredNow,
    withdrawBy: (exam) => withdrawDay(procedureOf(exam), study.catalog, exam, registeredNow(exam), today),
  });
  // The checklist is the season card's own part (one card for what the season asks: never a second one saying the same).
  const timeline = season ? (
    <Card flush>
      <View style={[styles.season, { padding: pad }]}>
        {/* What to do next names the card, in the deadline's amber only while a registration ends within 7 days; the semester only
            quietly beside it, and only while the lanes don't name theirs. Both wrap instead of cutting each other at large text sizes. */}
        <View style={styles.seasonHead}>
          {action ? (
            <Txt variant="section" tone={action.warn ? "warn" : "text"} tabular style={styles.shrink}>
              {action.text}
            </Txt>
          ) : null}
          {semesterList.length === 1 ? (
            <Txt variant="meta" tone="muted">
              {semesters}
            </Txt>
          ) : null}
        </View>
        <ExamSeasonTimeline season={season} today={today} showSemester={semesterList.length > 1} />
      </View>
      {checklist ? <RegistrationBlock checklist={checklist} catalog={study.catalog} today={today} onOpenExam={openExam} /> : null}
    </Card>
  ) : null;

  return (
    <Screen {...refresh} head={{ title: "Prüfungen" }} scrollRef={focus.scroll}>
      {/* As on Termine: while ILIAS or Alma are closed to this network, it says why the page shows their last state. */}
      <VpnNotice />
      {nothing ? <EmptyState text="Keine Prüfungen geplant." /> : null}
      {timeline}
      <DeadlineList deadlines={deadlines} catalog={study.catalog} today={today} />
      <AlmaLeftOverGroup items={leftOver} today={today} />
      {/* One column on every device (Philip, 11.11.: no split pages on the iPad) and one order (review O1: the iPad had the
          periods first, the iPhone "Demnächst"): the nearest dates first, then the periods. */}
      {before}
      {periods}
      <ToFollowGroup codes={overview.dateToFollow} study={study} today={today} almaOn={toFollowAlma} />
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
        <ExamRulesCard key={entry.procedure.id} procedure={entry.procedure} parts={entry.parts} />
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  rows: { borderTopWidth: StyleSheet.hairlineWidth },
  word: { fontWeight: "600" },
  seasonHead: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: SPACE.m, rowGap: SPACE.xs },
  shrink: { flexShrink: 1 },
  cards: { gap: SPACE.s },
  season: { gap: SPACE.m },
});
