import { moduleProcedureOf, stateOf, type IsoDate } from "@studium-autopilot/core";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useSnapshotSelector } from "../../state/store";
import { Card, ExamDayStrip, RowGroup, SPACE, type StripPin, TONE_TEXT, Txt, useLayout } from "../../ui";
import { ExamRow, examTitle } from "../dates/ExamRow";
import { examPills, examReadiness, examRegistration } from "../dates/examState";
import { withdrawDay } from "../dates/withdrawal";
import { useOpenExam } from "../dates/useOpenExam";
import { moduleLabel, useModuleColour } from "../model/modules";
import { cardShared, examPin, soonExams, type ExamTime } from "./examTime";

/**
 * Heute in the exam season (`examTime`): the days from today to the last exam with a pin per exam (Prüfungen' day strip: module
 * colour and code; on an iPad the countdown under it, above the week on a narrow layout the weekday and day), then a row per exam
 * as on Prüfungen: its day in the exam colour, registration and attempt, the study plan's state, then the countdown, the time,
 * the last day to withdraw, the share understood and the cards due. A state every exam shares stands once in the label line. The
 * header keeps ‹ › to the weeks. `stripWidth`: the strip's width as the page lays it out, for its first frame. `compact` (a
 * narrow layout above a lecture week): the strip, and a row only for today's and tomorrow's exams (`soonExams`), so the week's
 * morning stays on an iPhone's first screen (review U8-V2). Its pins are two lines, the exam's weekday and day under its code,
 * since most exams have no row and the line under the strip drops a day that would collide (review U8 R2-1); they are tall enough
 * to tap (R2-3), and each opens its exam.
 */
export function ExamTimeCard({
  time,
  today,
  accessory,
  stripWidth,
  compact = false,
}: {
  time: ExamTime;
  today: IsoDate;
  accessory: ReactNode;
  stripWidth?: number;
  compact?: boolean;
}) {
  const { study, plan, learning } = useSnapshotSelector(
    (s) => ({ study: s.study, plan: s.plan, learning: s.learning }),
    shallowEqual,
  );
  const openExam = useOpenExam();
  const { regular, pad } = useLayout();
  const colourOf = useModuleColour();

  const rows = (compact ? soonExams(time.exams, today) : time.exams).map((exam) => {
    const title = examTitle(exam, study.catalog);
    const registration = examRegistration(exam, null, null);
    const attempt = exam.interimTest || !exam.moduleCode ? undefined : stateOf(study.modules, exam.moduleCode)?.attempt;
    const procedure = moduleProcedureOf(study.catalog, exam.moduleCode);
    return {
      exam,
      title,
      registration,
      pills: examPills(exam, title, registration, undefined, attempt, procedure?.retake.maxAttempts),
      readiness:
        exam.moduleCode && !exam.interimTest ? examReadiness(exam.moduleCode, plan.modules, learning.decks) : null,
      withdrawBy: withdrawDay(procedure, study.catalog, exam, registration.registered, today),
    };
  });
  const shared = cardShared(rows, time.exams);

  const pinText = ({ exam }: StripPin) =>
    examPin(
      exam,
      exam.interimTest || !exam.moduleCode ? exam.event.title : moduleLabel(study.catalog, exam.moduleCode),
      today,
      compact,
    );

  const sharedWord = shared ? (
    <Txt variant="meta" tone={TONE_TEXT[shared.tone]} weight="semibold" numberOfLines={1}>
      {shared.label}
    </Txt>
  ) : null;

  return (
    <Card
      label="Prüfungszeit"
      accessory={
        shared ? (
          <>
            {sharedWord}
            {accessory}
          </>
        ) : (
          accessory
        )
      }
      flush
    >
      {/* With no row under it the strip ends the card, at the card's own inset. */}
      <View style={[styles.strip, { paddingHorizontal: pad }, rows.length ? null : { paddingBottom: pad }]}>
        {/* One-line pins only where every exam has a row with its day. */}
        <ExamDayStrip
          strip={time.strip}
          colourOf={colourOf}
          text={pinText}
          compact={!regular && !compact}
          months
          estimate={stripWidth}
          onPress={(exam) => openExam(exam.event.id)}
        />
      </View>
      {rows.length ? (
        <RowGroup bare>
          {rows.map((r) => (
            <ExamRow
              key={r.exam.event.id}
              exam={r.exam}
              title={r.title}
              today={today}
              pills={shared ? r.pills.filter((p) => p.label !== shared.label) : r.pills}
              registration={r.registration}
              showWindow={false}
              readiness={r.readiness}
              result={undefined}
              grade={undefined}
              inResitGroup={false}
              withdrawBy={r.withdrawBy}
              retakeBy={null}
            />
          ))}
        </RowGroup>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  strip: { paddingTop: SPACE.xs, paddingBottom: SPACE.s },
});
