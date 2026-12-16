import { daysBetween, type Exam, type IsoDate, type OverviewPeriod, type ProgrammeCatalog, type Registration } from "@studium-autopilot/core";
import { ALMA_ORIGIN, ALMA_PATHS } from "@studium-autopilot/uni";
import type { ReactNode } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { ExamDayStrip, type PinText } from "../../ui/ExamDayStrip";
import { periodStrip, type StripPin } from "../../ui/examSeason";
import { dateRange, distance, joinParts, keepParts, partRuns, shortDate } from "../../ui/format";
import { endsSoon, TONE_TEXT } from "../../ui/labels";
import { ProgressBar } from "../../ui/ProgressBar";
import { Txt, type TextTone } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useTheme } from "../../ui/useTheme";
import { openPageLink } from "../../ui/navigation";
import { moduleLabel, useModuleColour } from "../model/modules";
import { guessWord } from "../../ui/unofficial";
import { type StatePill } from "./examState";
import { windowText } from "./windowText";

/** Pins count down this close to an exam; further out they show the day. */
const COUNTDOWN_DAYS = 30;

/** Alma's start page: registering is under "Mein Studium › Studienplaner (mit Modulplan)" there (ZDV's Alma FAQ 10). */
const ALMA_START = ALMA_ORIGIN + ALMA_PATHS.start;

/**
 * One exam period (Haupttermin or Nachholtermin of a semester): one line with its name, days and distance; its registration
 * window with how much of it is left, a state all its exams share, as coloured words, and "In Alma anmelden" while it is open
 * and an exam isn't registered; what the rules say for its exams (`rules`: withdrawal and illness before, inspection after);
 * its days with a pin per exam, once it has one (a strip of empty days only repeated the range: review O1); the rows of its
 * exams under the strip. Once the window has closed with an exam still to write that the student didn't say they registered for,
 * the one way left (`late`).
 */
export function ExamPeriodCard({
  entry,
  today,
  catalog,
  shared,
  showSemester,
  unregistered,
  late,
  rules,
  onOpenExam,
  children,
}: {
  entry: OverviewPeriod;
  today: IsoDate;
  catalog: ProgrammeCatalog;
  /** The state all its exam rows share ("angemeldet"), said once here. */
  shared: StatePill | null;
  /** The shown periods belong to different semesters (otherwise the timeline's label names it). */
  showSemester: boolean;
  /** An exam of the period isn't registered yet (or it has none of the student's): the open window offers Alma. */
  unregistered: boolean;
  /** The window has closed and an exam still to write isn't marked registered. */
  late: boolean;
  /** What the rules say for the period's exams, with its source: one line, or one per general part where they differ. */
  rules: readonly { text: string; basis: string | null }[];
  /** A pin opens its exam's row on the page (`useExamFocus`). */
  onOpenExam: (eventId: string) => void;
  children: ReactNode;
}) {
  const { period } = entry;
  const { regular, pad } = useLayout();
  const colourOf = useModuleColour();
  const strip = periodStrip(entry, today);
  const when = period.start > today ? distance(period.start, today) : period.end >= today ? "läuft" : "vorbei";
  const pinText = (pin: StripPin): PinText => {
    const { exam } = pin;
    const code = exam.moduleCode ?? exam.event.title;
    const days = daysBetween(today, exam.date);
    const day = shortDate(exam.date, today);
    const name = exam.moduleCode ? moduleLabel(catalog, exam.moduleCode) : exam.event.title;
    if (pin.state === "passed") return { code, line: "bestanden", tone: "good", label: `${name}, ${day}, bestanden` };
    if (pin.state === "other") {
      const sitting = exam.sitting === "resit" ? "Nachholtermin" : "Haupttermin";
      return { code, line: day, tone: "muted", label: `${name}, ${sitting} ${day}` };
    }
    if (pin.state === "past") return { code, line: day, tone: "muted", label: `${name}, ${day}` };
    const soon = days <= COUNTDOWN_DAYS;
    return { code, line: soon ? distance(exam.date, today) : day, tone: "text", label: `${exam.interimTest ? exam.event.title : name}, ${day}, ${distance(exam.date, today)}` };
  };
  const [periodLine, estimatedRun, sharedRun] = partRuns([keepParts(joinParts(dateRange(period.start, period.end, today), when)), period.estimated && "geschätzt", !entry.registration && shared?.label]);
  return (
    <Card flush>
      <View style={{ padding: pad, gap: regular ? SPACE.m : SPACE.s }}>
        <View style={styles.titleLine}>
          <View style={styles.name}>
            <Txt variant="section">{period.sitting === "resit" ? "Nachholtermin" : "Haupttermin"}</Txt>
            {showSemester ? (
              <Txt variant="meta" tone="muted">
                {period.semester}
              </Txt>
            ) : null}
          </View>
          <Txt variant="meta" tone="text" tabular style={styles.shrink}>
            {periodLine}
            <StateWord run={estimatedRun} tone="warn" />
            {shared ? <StateWord run={sharedRun} tone={TONE_TEXT[shared.tone]} /> : null}
          </Txt>
        </View>
        {entry.registration ? <RegistrationLine window={entry.registration} today={today} shared={shared} offerAlma={unregistered} /> : null}
        {late ? <LateLine /> : null}
        {rules.length ? (
          // One general part's lines sit together, as one paragraph would.
          <View style={styles.rules}>
            {rules.map((rule) => (
              <RuleText key={rule.text} rule={rule} />
            ))}
          </View>
        ) : null}
        {strip.pins.length ? (
          <ExamDayStrip strip={strip} colourOf={colourOf} text={pinText} compact={!regular} onPress={(exam: Exam) => onOpenExam(exam.event.id)} />
        ) : null}
      </View>
      {children}
    </Card>
  );
}

/** A rule's line, its basis after it ("Krank: … · laut § 22 KRPO 2021"). */
function RuleText({ rule }: { rule: { text: string; basis: string | null } }) {
  const [text, basis] = partRuns([rule.text, rule.basis]);
  return (
    <Txt variant="meta" tone="muted">
      {text}
      {basis ? (
        <Txt variant="meta" tone="muted">
          {basis}
        </Txt>
      ) : null}
    </Txt>
  );
}

/** A state word after the line it belongs to, in its own colour, its "·" with it ("geschätzt", "angemeldet"). */
function StateWord({ run, tone }: { run: string | null | undefined; tone: TextTone }) {
  return run ? (
    <Txt variant="meta" tone={tone} style={styles.word}>
      {run}
    </Txt>
  ) : null;
}

/**
 * After the window: only a written application to the Prüfungsausschuss, before the exam, admits a student late (Prüfungsamt WiSo,
 * "Alma - Neues Campus-Management"; P011); the Prüfungsamt is on Kontakte & Orte.
 */
function LateLine() {
  return (
    <View style={styles.registration}>
      <Txt variant="meta" tone="muted" style={styles.registrationText}>
        Nicht angemeldet? Nachträglich nur auf schriftlichen Antrag beim Prüfungsausschuss, vor der Prüfung.
      </Txt>
      <Button label="Prüfungsamt" icon="building.columns" small onPress={() => openPageLink("/kontakte")} />
    </View>
  );
}

/**
 * "Anmeldung 07.12. – 18.01. · läuft · noch 5 Tage · angemeldet", with a bar of the window that is behind while it is open, and
 * "In Alma anmelden" then where an exam still needs it.
 */
function RegistrationLine({ window, today, shared, offerAlma }: { window: Registration; today: IsoDate; shared: StatePill | null; offerAlma: boolean }) {
  const { colors } = useTheme();
  const { regular } = useLayout();
  const { from, until } = window;
  const { span, state } = windowText(window, today);
  const [line, sharedRun] = partRuns([keepParts(joinParts(`Anmeldung ${span}`, state, guessWord(window.event))), shared?.label]);
  const soon = window.phase === "open" && until !== undefined && endsSoon(until, today);
  const elapsed = window.phase === "open" && from && until ? Math.max(0, Math.min(1, daysBetween(from, today) / (daysBetween(from, until) + 1))) : null;
  return (
    <View style={styles.registration}>
      {/* In the text colour while it is ahead or open (Obsidian set its dates in bold): the period's first deadline outranks the
          rule line under it. Muted once it has closed. */}
      <Txt variant="meta" tone={soon ? "warn" : window.phase === "closed" ? "muted" : "text"} tabular style={styles.registrationText}>
        {line}
        {shared ? <StateWord run={sharedRun} tone={TONE_TEXT[shared.tone]} /> : null}
      </Txt>
      {elapsed !== null ? (
        <View style={[styles.window, regular ? styles.windowWide : null]}>
          <ProgressBar share={elapsed} color={colors.warnBar} height={5} />
        </View>
      ) : null}
      {window.phase === "open" && offerAlma ? (
        <Button
          label="In Alma anmelden"
          icon="safari"
          variant="recommended"
          small
          accessibilityLabel="In Alma anmelden: öffnet Alma, dort Mein Studium, Studienplaner mit Modulplan, Modul, Anmelden"
          onPress={() => void Linking.openURL(ALMA_START)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  titleLine: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", columnGap: SPACE.m, rowGap: SPACE.xs },
  name: { flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", columnGap: SPACE.s, flexShrink: 1 },
  shrink: { flexShrink: 1 },
  registration: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: SPACE.m, rowGap: SPACE.xs },
  word: { fontWeight: "600" },
  rules: { gap: SPACE.xs },
  registrationText: { flexShrink: 1 },
  window: { width: 96, marginTop: -4 },
  windowWide: { width: 140 },
});
