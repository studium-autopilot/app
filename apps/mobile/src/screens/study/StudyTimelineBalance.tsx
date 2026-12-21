import { type StudyData, type StudyProgress } from "@studium-autopilot/core";

import { Pressable, StyleSheet, View } from "react-native";
import {
  decimal,
  Icon,
  ICON,
  joinParts,
  ORIENTATION_LABEL,
  PRESSED_OPACITY,
  RADIUS,
  RangeBar,
  SlotMeter,
  SPACE,
  Txt,
  useTheme,
} from "../../ui";

import { DegreeBalance } from "./DegreeBalance";
import { orientationSlots } from "./studyModel";

/** A toggle is 32 pt high; with this it is a 44 pt target. */

const TOGGLE_SLOP = { top: 6, bottom: 6, left: 6, right: 6 };

/** ECTS done and planned on one bar and the Orientierungsprüfung in slots, a line each, as in Obsidian's balance. */
export function Balance({
  study,
  progress,
  plannedEcts,
}: {
  study: StudyData;
  progress: StudyProgress;
  plannedEcts: number;
}) {
  const { earned, total, additional } = progress.ects;
  const composed = study.catalog.composition !== undefined && progress.ects.parts !== undefined;
  const orientation = composed ? null : progress.ects.orientation;
  const slots = orientation ? orientationSlots(study, orientation.passed) : null;
  const planned = Math.min(total, Math.max(earned, plannedEcts));
  const ectsText = joinParts(
    `${decimal(earned)} / ${total}`,
    planned > earned ? `${decimal(planned)} geplant` : null,
    additional ? `+ ${decimal(additional)} Zusatz` : null,
  );
  return (
    <>
      <View
        style={styles.measure}
        accessible
        accessibilityLabel={`ECTS: ${decimal(earned)} von ${total} bestanden, ${decimal(planned)} geplant`}
      >
        <Txt variant="label" tone="muted">
          ECTS
        </Txt>
        <View style={styles.bar}>
          <RangeBar done={earned} planned={planned} min={total} max={total} height={8} />
        </View>
        <Txt variant="meta" tone="text" tabular>
          {ectsText}
        </Txt>
      </View>
      {orientation && slots ? (
        <View
          style={styles.measure}
          accessible
          accessibilityLabel={`${ORIENTATION_LABEL[orientation.kind].name}: ${decimal(orientation.ects)} von ${orientation.required} ECTS${orientation.passed.length ? `, ${orientation.passed.join(", ")}` : ""}`}
        >
          <Txt variant="label" tone="muted">
            {ORIENTATION_LABEL[orientation.kind].name}
          </Txt>
          <SlotMeter slots={slots} accessibilityLabel="" />
          <View style={styles.flex} />
          <Txt variant="meta" tone={orientation.met ? "good" : "text"} tabular>
            {orientation.met
              ? ORIENTATION_LABEL[orientation.kind].done
              : `${decimal(orientation.ects)} / ${orientation.required}`}
          </Txt>
        </View>
      ) : null}
      {composed ? <DegreeBalance study={study} ects={progress.ects} /> : null}
    </>
  );
}

/**
 * The Studienverlauf, Studium's first card: the day of the study time, or the forecast where it is late, over the Studienreise
 * (`JourneyPath`: the semesters as stations on a winding path, today, the milestones, the degree as the goal; longer where the
 * forecast needs it), then a line each for ECTS, Orientierungsprüfung, the next milestone and the forecast where it adds. The semesters as columns
 * (`SemesterColumns`) and the rules and deadlines with their sources (`studyRuleGroups`) open in the card, the Musterstudienplan
 * from its head. Under the card the rows of the semester the
 * student tapped (the current one at first): its modules, milestones with their dates and modules one may add there; then the
 * modules without a semester.
 */
export function Toggle({ label, open, onPress }: { label: string; open: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      hitSlop={TOGGLE_SLOP}
      accessibilityState={{ expanded: open }}
      style={({ pressed }) => [styles.toggle, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      <Txt variant="meta" tone="accentText">
        {label}
      </Txt>
      <Icon
        name={open ? "chevron.up" : "chevron.down"}
        size={ICON.chevron}
        color={colors.accentText}
        weight="semibold"
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { flexDirection: "row", alignItems: "center", gap: 3 },
  mark12: { width: 12, alignItems: "center" },
  head: { flexDirection: "row", alignItems: "baseline", flexWrap: "wrap", columnGap: SPACE.s },
  measure: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    columnGap: SPACE.s,
    rowGap: SPACE.xs,
    minHeight: 20,
  },
  bar: { flexGrow: 1, flexBasis: 72 },
  note: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  mark: { width: 9, height: 9, borderWidth: 1.5, marginHorizontal: 1, transform: [{ rotate: "45deg" }] },
  spot: { width: 9, height: 9, borderRadius: RADIUS.pill, marginHorizontal: 1 },
  flex: { flexGrow: 1, flexShrink: 1 },
  end: { marginLeft: "auto" },
  toggles: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    columnGap: SPACE.l,
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: SPACE.xs,
  },
  toggle: { flexDirection: "row", alignItems: "center", gap: SPACE.xs, minHeight: 32 },
  rules: { marginTop: -SPACE.s },
});
