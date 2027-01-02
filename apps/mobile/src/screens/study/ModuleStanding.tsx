import {
  daysBetween,
  isDone,
  type Exam,
  type GradeScale,
  type IsoDate,
  type ModuleCode,
  type ModuleState,
  type ModuleStatus,
} from "@studium-autopilot/core";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { eventHref } from "../model/events";
import {
  distance,
  guessWord,
  Icon,
  ICON,
  joinParts,
  keepParts,
  markLabel,
  MODULE_STATUS_LABEL,
  MODULE_STATUS_TONE,
  partRuns,
  PRESSED_OPACITY,
  RADIUS,
  shortDate,
  SPACE,
  timeRange,
  TONE_TEXT,
  Txt,
  TYPE,
  useLayout,
  useTheme,
} from "../../ui";
import { headlineLeads, type ModuleHeadline } from "./moduleHeadline";
import { examFact } from "./studyModel";

/** A part of the header that opens what it names. */
function Opens({
  children,
  onPress,
  label,
}: {
  children: ReactNode;
  onPress?: (() => void) | undefined;
  label?: string;
}) {
  return onPress ? (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={SPACE.xs}
      style={({ pressed }) => (pressed ? styles.pressed : null)}
    >
      {children}
    </Pressable>
  ) : (
    <View>{children}</View>
  );
}

/** The module's status as a framed button with a pencil: what it is, and that a tap changes it. Alma's refusal wins over "angemeldet". */
function StatusButton({
  status,
  refused,
  onPress,
}: {
  status: ModuleStatus;
  refused: string | null;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const said = status === "registered" ? refused : null;
  const label = said ?? MODULE_STATUS_LABEL[status];
  const tint = said ? "warn" : MODULE_STATUS_TONE[status];
  const tone = tint === "neutral" ? "muted" : TONE_TEXT[tint];
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Status ${label}, ändern`}
      hitSlop={SPACE.s}
      style={({ pressed }) => [
        styles.status,
        { borderColor: colors.borderStrong, backgroundColor: pressed ? colors.surface2 : colors.card },
      ]}
    >
      <Txt variant="meta" weight="semibold" tone={tone} style={styles.word}>
        {label}
      </Txt>
      <Icon name="pencil" size={ICON.chevron} color={colors.muted} />
    </Pressable>
  );
}

const examName = (exam: Exam) => (exam.sitting === "resit" ? "Nachholprüfung" : "Prüfung");

/**
 * Where the module stands, under its title and full name (Philip, 13.11.: "This section need to get unified into one header and
 * avoid redundant or unnecessary info"; 30.11.: "too much info on page"). At the body size while nothing is close: the exam and
 * its distance in the text colour, then its day ("Prüfung in 74 Tagen", "Fr 12.02., 10:00–11:00"), in one line on an iPad. An
 * exam 74 days away as the page's largest words outweighed today's class (module page declutter, round 2). Once it matters, it
 * leads again as the page's one statement in the serif (`headlineLeads`: an exam within three weeks, in `warn` within one; a
 * grade), its facts in the line under it. What names an exam opens its date.
 *
 * Beside it the status, always there and framed, since a tap on it changes it (Philip, 23.12.: after the results a grade was six
 * taps away); so does a tap on the grade, or on "Note eintragen" where a passed module still lacks its grade. The ⋯ menu's and
 * Modulinfo's ways there stay. The exam's form ("Klausur 60 Min.") is Modulinfo's with the handbook's other facts (round 3).
 */
export function ModuleStanding({
  code,
  state,
  headline,
  exam,
  examExpected,
  examsIn,
  refused,
  today,
  scale,
  gradeLacks,
}: {
  code: ModuleCode;
  state: ModuleState | undefined;
  /** The module's grade scale (`moduleScale`). */
  scale: GradeScale;
  headline: ModuleHeadline;
  exam: Exam | null;
  examExpected: boolean;
  /** The portal the faculty's exam dates stand in, when the app doesn't have them (`planElsewhere`). */
  examsIn?: string;
  /** Alma's word where it lists the module as not registered ("nicht zugelassen"). */
  refused: string | null;
  today: IsoDate;
  /** Passed, and the module has a grade the student hasn't entered. */
  gradeLacks: boolean;
}) {
  const { regular, largeText } = useLayout();
  const status = state?.status ?? "open";
  const change = () => router.push({ pathname: "/modulstatus", params: { code } });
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
            ? examsIn
              ? `Prüfung: siehe ${examsIn}`
              : "Prüfung: Termin folgt"
            : null;
  const examWhen = (e: Exam) =>
    [shortDate(e.date, today), timeRange(e.startMinute, e.event.endMinute)].filter(Boolean).join(", ");
  const facts = [
    headline.kind === "exam" ? examWhen(headline.exam) : null,
    headline.kind === "exam" ? guessWord(headline.exam) : null,
    attempt,
    // A done module says when: the semester it was taken in, the exam's day.
    isDone(status) ? (state?.plannedSemester ?? null) : null,
    taken ? `${examName(taken)} ${shortDate(taken.date, today)}` : null,
  ].filter((fact): fact is string => Boolean(fact));
  const leads = headlineLeads(headline, today);
  const examDays = headline.kind === "exam" ? daysBetween(today, headline.exam.date) : null;
  const shownExam = headline.kind === "exam" ? headline.exam : taken;
  const open = shownExam ? () => router.push(eventHref(shownExam.event.id)) : undefined;
  const size = regular ? null : styles.compact;
  // The facts break only between their parts, but between their words at the largest text sizes, where a part is longer than
  // a phone's line ("Mo 08.02., 12:00–13:30" broke inside the time).
  const factLine = facts.length ? joinParts(...facts) : null;
  const shownFacts = factLine && (largeText ? factLine : keepParts(factLine));
  const graded = headline.kind === "grade";
  // Beside the status stands what leads; its facts follow in a line of their own, which the button never narrows. An iPad has
  // the room for both in one line.
  const oneLine = regular && !leads && !gradeLacks;
  const [first, rest] = partRuns([statement, oneLine ? shownFacts : null]);
  const top = leads ? (
    <Txt variant="metric" tone={examDays !== null && examDays <= 7 ? "warn" : "text"} tabular>
      {statement}
    </Txt>
  ) : gradeLacks ? (
    <Txt tone="accentText" weight="medium" style={size}>
      Note eintragen
    </Txt>
  ) : first || rest ? (
    <Txt tone="muted" tabular style={size}>
      {first ? (
        <Txt tone="text" tabular style={size}>
          {first}
        </Txt>
      ) : null}
      {rest}
    </Txt>
  ) : null;
  const topLabel = gradeLacks
    ? "Note eintragen"
    : graded
      ? `${statement}, ändern`
      : [statement, ...(oneLine ? facts : [])].filter(Boolean).join(", ");
  return (
    <View style={styles.standing}>
      <View style={[styles.head, largeText ? styles.stacked : null]}>
        {top ? (
          <View style={styles.top}>
            {/* A grade is changed where it stands; what names the exam opens it. */}
            <Opens onPress={graded || gradeLacks ? change : open} label={topLabel}>
              {top}
            </Opens>
          </View>
        ) : null}
        <StatusButton status={status} refused={refused} onPress={change} />
      </View>
      {shownFacts && !oneLine ? (
        <Opens onPress={open} label={facts.join(", ")}>
          <Txt tone="muted" tabular style={size}>
            {shownFacts}
          </Txt>
        </Opens>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  standing: { gap: SPACE.xs },
  head: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  stacked: { flexDirection: "column", alignItems: "flex-start" },
  top: { flexShrink: 1, minWidth: 0 },
  status: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 32,
    maxWidth: "100%",
    paddingHorizontal: 10,
    borderWidth: 1,
    borderRadius: RADIUS.control,
  },
  word: { flexShrink: 1 },
  // A phone's line at the dense rows' title size, in their line.
  compact: { fontSize: TYPE.dense, lineHeight: 19 },
  pressed: { opacity: PRESSED_OPACITY },
});
