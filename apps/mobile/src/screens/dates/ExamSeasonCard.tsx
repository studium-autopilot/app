import type { IsoDate, ProgrammeCatalog } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { Card, ExamSeasonTimeline, SPACE, Txt, useLayout, type ExamSeason, type seasonAction } from "../../ui";
import { RegistrationBlock } from "./RegistrationBlock";
import type { RegistrationChecklist } from "./registrationChecklist";

/**
 * The exam season's top card on Prüfungen: what the season asks next, the semester when the lanes share one, the timeline itself,
 * and the embedded registration checklist while a registration window is coming up or open.
 */
export function ExamSeasonCard({
  season,
  action,
  semester,
  showSemester,
  checklist,
  catalog,
  today,
  onOpenExam,
}: {
  season: ExamSeason;
  action: ReturnType<typeof seasonAction>;
  semester: string | null;
  showSemester: boolean;
  checklist: RegistrationChecklist | null;
  catalog: ProgrammeCatalog;
  today: IsoDate;
  onOpenExam: (eventId: string) => void;
}) {
  const { pad } = useLayout();
  return (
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
          {semester ? (
            <Txt variant="meta" tone="muted">
              {semester}
            </Txt>
          ) : null}
        </View>
        <ExamSeasonTimeline season={season} today={today} showSemester={showSemester} />
      </View>
      {checklist ? (
        <RegistrationBlock checklist={checklist} catalog={catalog} today={today} onOpenExam={onOpenExam} />
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  seasonHead: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    justifyContent: "space-between",
    columnGap: SPACE.m,
    rowGap: SPACE.xs,
  },
  shrink: { flexShrink: 1 },
  season: { gap: SPACE.m },
});
