import { isOtherProgramme, MAX_DAILY_MINUTES } from "@studium-autopilot/core";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { shallowEqual, useActions, useSnapshotSelector } from "../../state/store";
import { openPage } from "../../runtime/navigation";
import { useNow } from "../model/useNow";
import {
  Card,
  dayMonth,
  DenseRow,
  joinParts,
  keepParts,
  minutes,
  ProgressBar,
  RowGroup,
  SPACE,
  StepButton,
  TAP,
  Txt,
  useLayout,
  useTheme,
  useToast,
  weekdayShort,
} from "../../ui";
import { useMissingData } from "../today/useDataState";
import { useCodeBlock } from "./useCodeBlock";
import { asksForStand } from "./planSetupModel";
import { todayProgress, todayRows, type TodayRow } from "./todayModel";
import { TodayRest } from "./TodayRest";

/**
 * Lernplan › Heute in one card, so it fits an iPhone's first screen: on Heute today's study time with − and + in the header (not
 * on Lernplan, Philip 05.12.: the page shows where the student stands, the time is set on Heute), a bar of
 * what is done of it, then the chapters and to-dos filling it in compact rows (module block, title, "überfällig" as a coloured
 * word, a check). A checked row stays in its place, checked. As tall as its rows, also in the exam season on Heute. `heading`
 * (Lernplan, where the card is what the page is for): "Heute" and the day in the serif instead of the caps label, today's rows a
 * size larger on an iPad with their time beside the check (`inline`; review o4 #10: the check stood far from what it ticks); on
 * Heute the card keeps its label among the tiles. `room`: the height its place gives it (Heute's column beside the lists in the
 * exam season), which the rest of this week fills after today's rows (`TodayRest`) with whole rows, so the column ends at most a
 * row above the lists instead of 170 pt (review o5); the card stays as tall as its rows. `dated`: beside a week card showing
 * another week (a week without sessions in iPad landscape), the label and the rest of the week carry their dates, so neither
 * reads as that week's. While "Wo stehst du?" is open (`PlanSnapshot.setup`) the card leads there, with the day's to-dos: its chapters
 * would be a guess. Nothing for a programme the app doesn't have yet: its Lernplan, by module, stays away (`ui/pages.ts`).
 */
export function LearningToday(props: LearningTodayProps = {}) {
  const study = useSnapshotSelector((s) => s.study);
  return isOtherProgramme(study.profile) ? null : <TodayCard {...props} />;
}

interface LearningTodayProps {
  heading?: boolean;
  room?: number;
  dated?: boolean;
}

function TodayCard({ heading = false, room, dated = false }: LearningTodayProps) {
  const { plan, todos } = useSnapshotSelector((s) => ({ plan: s.plan, todos: s.todos }), shallowEqual);
  const actions = useActions();
  const toast = useToast();
  const { today } = useNow();
  const missing = useMissingData();
  const codeBlock = useCodeBlock();
  const { colors, categories } = useTheme();
  const { pad } = useLayout();
  // Where the rest of the week begins in the card: what of `room` is left for it below.
  const [restTop, setRestTop] = useState<number | null>(null);
  const restHeight =
    room !== undefined && restTop !== null ? Math.floor(room - restTop - StyleSheet.hairlineWidth) : null;
  const rows = todayRows(plan, todos, today);
  const progress = todayProgress(plan);
  const asks = asksForStand(plan, missing.central);
  const assisted = useSnapshotSelector((s) => s.connector.available);
  const check = ({ pick, done }: TodayRow) => {
    void actions.learning.checkToday(pick, !done);
    if (done) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    toast({
      text: "Abgehakt.",
      action: { label: "Rückgängig", onPress: () => void actions.learning.checkToday(pick, false) },
    });
  };
  const step = (delta: number) =>
    void actions.learning.setDailyMinutes(Math.max(0, Math.min(MAX_DAILY_MINUTES, plan.minutes + delta)));
  const stepper = (
    <View style={styles.stepper}>
      <StepButton icon="minus" label="15 Minuten weniger" disabled={plan.minutes <= 0} onPress={() => step(-15)} />
      <Txt variant="rowTitle" tabular>
        {plan.minutes ? minutes(plan.minutes) : "keine"}
      </Txt>
      <StepButton
        icon="plus"
        label="15 Minuten mehr"
        disabled={plan.minutes >= MAX_DAILY_MINUTES}
        onPress={() => step(15)}
      />
    </View>
  );

  return (
    <Card
      label={
        heading
          ? undefined
          : dated
            ? joinParts("Heute lernen", `${weekdayShort(today)} ${dayMonth(today)}`)
            : "Heute lernen"
      }
      accessory={heading || asks ? undefined : stepper}
      flush
    >
      {heading ? (
        <View style={[styles.head, { paddingHorizontal: pad }]}>
          <View style={styles.title} accessibilityRole="header">
            <Txt variant="section">Heute</Txt>
            <Txt variant="meta" tone="muted">{`${weekdayShort(today)} ${dayMonth(today)}`}</Txt>
          </View>
        </View>
      ) : null}
      {asks ? (
        <DenseRow
          title={assisted ? "Schalt deinen Lernplan frei" : "Sag dem Lernplan, wo du stehst"}
          block={{ symbol: "flag", color: categories.learning }}
          meta={assisted ? "Dein Assistent sieht nach und fragt dich" : "Dann weißt du jeden Tag, was dran ist"}
          end={{ kind: "chevron" }}
          onPress={() => openPage("/lernplan")}
        />
      ) : null}
      {!asks && plan.minutes > 0 && (rows.length > 0 || !missing.central) ? (
        <View style={[styles.progress, { paddingHorizontal: pad }]}>
          <View style={styles.bar}>
            <ProgressBar share={plan.spent / plan.minutes} color={progress.done ? colors.good : colors.accentText} />
          </View>
          <Txt variant="meta" tone={progress.done ? "good" : "muted"}>
            {progress.text}
          </Txt>
        </View>
      ) : null}
      {rows.length ? (
        <RowGroup bare>
          {rows.map((row) => (
            <DenseRow
              key={row.pick.id}
              title={row.title}
              strike={row.done}
              block={
                row.pick.moduleCode ? codeBlock(row.pick.moduleCode) : { symbol: "checklist", color: colors.muted }
              }
              // Ticked for today, a chapter still not understood stays overdue: the word stays, quiet, as the headline counts it.
              states={row.overdue ? [{ label: "überfällig", tone: row.done ? "neutral" : "warn" }] : undefined}
              meta={row.meta ? keepParts(row.meta) : undefined}
              end={{
                kind: "check",
                checked: row.done,
                onToggle: () => check(row),
                label: row.done ? "Nicht mehr abgehakt" : "Abhaken",
              }}
              roomy={heading}
              inline={heading}
            />
          ))}
        </RowGroup>
      ) : asks ? null : (
        <Txt tone="muted" style={[styles.empty, { paddingHorizontal: pad }]}>
          {missing.central
            ? "Der Lernplan ist noch nicht geladen."
            : plan.minutes
              ? "Heute steht im Lernplan nichts an."
              : "Heute ist keine Lernzeit eingeplant."}
        </Txt>
      )}
      {room !== undefined && !asks ? (
        <View onLayout={(e) => setRestTop(e.nativeEvent.layout.y)}>
          {restHeight !== null && restHeight >= TAP ? <TodayRest height={restHeight} dated={dated} /> : null}
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  stepper: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  head: { flexDirection: "row", alignItems: "center", gap: SPACE.s, paddingTop: SPACE.m, paddingBottom: SPACE.xs },
  title: { flex: 1, flexDirection: "row", alignItems: "baseline", gap: SPACE.s },
  progress: { flexDirection: "row", alignItems: "center", gap: SPACE.s, paddingBottom: SPACE.xs },
  bar: { flex: 1, marginTop: -4 },
  empty: { paddingVertical: SPACE.m },
});
