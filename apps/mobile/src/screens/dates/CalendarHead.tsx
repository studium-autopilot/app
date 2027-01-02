import { StyleSheet, View } from "react-native";
import type { DatesScale } from "../../state/store";
import { Segmented, SPACE, Txt } from "../../ui";
import { CalendarHeaderIcon } from "./CalendarHeaderIcon";

const SCALES: readonly { key: DatesScale; label: string }[] = [
  { key: "week", label: "Woche" },
  { key: "month", label: "Monat" },
  { key: "semester", label: "Semester" },
];

export function ScaleSwitch({ scale, onScale }: { scale: DatesScale; onScale: (scale: DatesScale) => void }) {
  return <Segmented<DatesScale> small options={SCALES} value={scale} onChange={onScale} />;
}

const STEP_LABEL: Readonly<Record<DatesScale, readonly [string, string]>> = {
  week: ["Vorige Woche", "Nächste Woche"],
  month: ["Voriger Monat", "Nächster Monat"],
  semester: ["Voriges Semester", "Nächstes Semester"],
};

export function Steps({ scale, onStep }: { scale: DatesScale; onStep: (by: -1 | 1) => void }) {
  const [back, ahead] = STEP_LABEL[scale];
  return (
    <View style={styles.steps}>
      <CalendarHeaderIcon name="chevron.left" label={back} onPress={() => onStep(-1)} />
      <CalendarHeaderIcon name="chevron.right" label={ahead} onPress={() => onStep(1)} />
    </View>
  );
}

/** A phone's line over the calendar: the month or semester in sight, where in the semester that is, and how much of it to show. */
export function CalendarHead({
  title,
  place,
  scale,
  onScale,
  onStep,
}: {
  title: string;
  place: string;
  scale: DatesScale;
  onScale: (scale: DatesScale) => void;
  /** Draws ‹ ›, where no finger turns the pages: a narrow window of the Windows app. */
  onStep?: (by: -1 | 1) => void;
}) {
  return (
    <View style={styles.head}>
      <View style={styles.name} accessibilityRole="header">
        <Txt variant="section" numberOfLines={1}>
          {title}
        </Txt>
        <Txt variant="small" tone="muted" numberOfLines={2}>
          {place}
        </Txt>
      </View>
      {onStep ? <Steps scale={scale} onStep={onStep} /> : null}
      <ScaleSwitch scale={scale} onScale={onScale} />
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: SPACE.s },
  name: { flexGrow: 1, flexShrink: 1, minWidth: 110 },
  steps: { flexDirection: "row" },
});
