import { daysBetween, isDone, type Exam, type GradeScale, type IsoDate, type ModuleState } from "@studium-autopilot/core";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { distance, joinParts, keepParts, partRuns, shortDate, timeRange } from "../../ui/format";
import { markLabel } from "../../ui/gradeText";
import { MODULE_STATUS_LABEL, MODULE_STATUS_TONE, TONE_TEXT } from "../../ui/labels";
import { Txt } from "../../ui/Text";
import { PRESSED_OPACITY, SPACE, TYPE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { eventHref } from "../model/events";
import { guessWord } from "../../ui/unofficial";
import { headlineLeads, statusInHeader, type ModuleHeadline } from "./moduleHeadline";
import { examFact } from "./studyModel";

/** A part of the header that opens what it names. */
function Opens({ children, onPress, label }: { children: ReactNode; onPress?: (() => void) | undefined; label?: string }) {
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={SPACE.s} style={({ pressed }) => (pressed ? styles.pressed : null)}>
      {children}
    </Pressable>
  ) : (
    <View>{children}</View>
  );
}

const examName = (exam: Exam) => (exam.sitting === "resit" ? "Nachholprüfung" : "Prüfung");

/**
 * Where the module stands, under its title and full name (Philip, 13.11.: "This section need to get unified into one header and
 * avoid redundant or unnecessary info"; 30.11.: "too much info on page"). One line at the body size says it while nothing is
 * close: the exam and its distance in the text colour, then its day ("Prüfung in 74 Tagen · Fr 12.02., 10:00–11:00"), one line
 * on a phone too. An exam 74 days away as the page's largest words outweighed today's class (module page declutter, round 2).
 * Once it matters, it leads again as the page's one statement in the serif (`headlineLeads`: an exam within three weeks, in
 * `warn` within one; a grade), its facts in the line under it. The line opens the exam's date. It ends in the status only
 * where that says what the student did or has to do ("angemeldet", `statusInHeader`); the exam's form ("Klausur 60 Min."),
 * needed once before the exam, is Modulinfo's with the handbook's other facts (round 3). The status is changed from the
 * page's ⋯ menu and from Modulinfo; the plan's state is its Lernplan's (≡ › Lernplan). Nothing where there is nothing to
 * say (a running module without an exam).
 */
export function ModuleStanding({ state, headline, exam, examExpected, today, scale }: {
  state: ModuleState | undefined;
  /** The module's grade scale (`moduleScale`). */
  scale: GradeScale;
  headline: ModuleHeadline;
  exam: Exam | null;
  examExpected: boolean;
  today: IsoDate;
}) {
  const { regular, largeText } = useLayout();
  const status = state?.status ?? "open";
  const taken = exam && examFact(exam, status, examExpected) === "taken" ? exam : null;
  const attempt = state?.attempt && state.attempt > 1 && headline.kind === "exam" ? `${state.attempt}. Versuch` : null;
  const statement =
    headline.kind === "exam"
      ? `${examName(headline.exam)} ${distance(headline.exam.date, today)}`
      : headline.kind === "grade"
        ? markLabel(headline.grade, scale)
        : headline.kind === "planned"
          ? `Geplant für ${headline.semester}`
          : headline.kind === "pending"
            ? "Prüfung: Termin folgt"
            : null;
  const examWhen = (e: Exam) => [shortDate(e.date, today), timeRange(e.startMinute, e.event.endMinute)].filter(Boolean).join(", ");
  const facts = [
    headline.kind === "exam" ? examWhen(headline.exam) : null,
    headline.kind === "exam" ? guessWord(headline.exam) : null,
    attempt,
    // A done module says when: the semester it was taken in, the exam's day.
    isDone(status) ? (state?.plannedSemester ?? null) : null,
    taken ? `${examName(taken)} ${shortDate(taken.date, today)}` : null,
  ].filter((fact): fact is string => Boolean(fact));
  const word = statusInHeader(status, headline) ? MODULE_STATUS_LABEL[status] : null;
  const tone = MODULE_STATUS_TONE[status] === "neutral" ? "muted" : TONE_TEXT[MODULE_STATUS_TONE[status]];
  const leads = headlineLeads(headline, today);
  const examDays = headline.kind === "exam" ? daysBetween(today, headline.exam.date) : null;
  const shownExam = headline.kind === "exam" ? headline.exam : taken;
  const open = shownExam ? () => router.push(eventHref(shownExam.event.id)) : undefined;
  const size = regular ? null : styles.compact;
  if (!statement && !facts.length && !word) return null;
  // The facts break only between their parts, but between their words at the largest text sizes, where a part is longer than
  // a phone's line ("Mo 08.02., 12:00–13:30" broke inside the time).
  const factLine = facts.length ? joinParts(...facts) : null;
  const [first, rest, last] = partRuns([leads ? null : statement, factLine && (largeText ? factLine : keepParts(factLine)), word]);
  const line =
    first || rest || last ? (
      <Txt tone="muted" tabular style={size}>
        {first ? (
          <Txt tone="text" tabular style={size}>
            {first}
          </Txt>
        ) : null}
        {rest}
        {last ? (
          <Txt tone={tone} style={[size, tone === "muted" ? null : styles.strong]}>
            {last}
          </Txt>
        ) : null}
      </Txt>
    ) : null;
  const label = [statement, ...facts, word ? `Status ${word}` : null].filter(Boolean).join(", ");
  if (!leads || !statement) {
    return (
      <Opens onPress={open} label={label}>
        {line}
      </Opens>
    );
  }
  return (
    <Opens onPress={open} label={label}>
      <View style={styles.part}>
        <Txt variant="metric" tone={examDays !== null && examDays <= 7 ? "warn" : "text"} tabular>
          {statement}
        </Txt>
        {line}
      </View>
    </Opens>
  );
}

const styles = StyleSheet.create({
  part: { gap: SPACE.xs },
  strong: { fontWeight: "600" },
  // A phone's line at the dense rows' title size, in their line.
  compact: { fontSize: TYPE.dense, lineHeight: 19 },
  pressed: { opacity: PRESSED_OPACITY },
});
