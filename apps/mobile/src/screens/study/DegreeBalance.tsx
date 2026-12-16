import { trackRules, type EctsSummary, type StudyData } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { decimal } from "../../ui/format";
import { ORIENTATION_LABEL } from "../../ui/labels";
import { ProgressBar } from "../../ui/ProgressBar";
import { SlotMeter } from "../../ui/SlotMeter";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { PART_MISSING, PART_SLOT_LABEL } from "../settings/profileChoices";
import { orientationSlots } from "./studyModel";

/**
 * A degree made of parts in the Studienverlauf's balance, under the degree's ECTS: each part's own, its name over a bar as the
 * Gesamtnote's parts stand, and its own Orientierungsprüfung (or Fristmodule, `ORIENTATION_LABEL`) by its own rule and deadline
 * (one part's done never reads as the other's, docs/study-model.md › Degrees made of parts). A slot the app has no catalog for
 * stands under them, saying so.
 */
export function DegreeBalance({ study, ects }: { study: StudyData; ects: EctsSummary }) {
  const composition = study.catalog.composition;
  if (!composition || !ects.parts) return null;
  const rules = trackRules(study.catalog, study.profile.track).parts ?? [];
  return (
    <View style={styles.parts}>
      {composition.parts.map((part, index) => {
        const own = ects.parts?.[index];
        if (!own) return null;
        const rule = rules[index]?.orientation;
        const op = own.orientation;
        const slots = op && rule ? orientationSlots(study, op.passed, rule) : null;
        return (
          <View key={part.id} style={styles.part}>
            <View style={styles.line} accessible accessibilityLabel={`${part.name}: ${decimal(own.earned)} von ${own.total} ECTS`}>
              <Txt variant="meta" tone="text" style={styles.flex}>
                {part.name}
              </Txt>
              <Txt variant="meta" tone="muted" tabular>
                {`${decimal(own.earned)} / ${own.total}`}
              </Txt>
            </View>
            <ProgressBar share={own.total ? own.earned / own.total : 0} />
            {op && slots ? (
              <View
                style={styles.line}
                accessible
                accessibilityLabel={`${ORIENTATION_LABEL[op.kind].name} ${part.name}: ${op.met ? ORIENTATION_LABEL[op.kind].done : `${decimal(op.ects)} von ${op.required} ECTS`}`}
              >
                <Txt variant="small" tone="muted">
                  {ORIENTATION_LABEL[op.kind].name}
                </Txt>
                <SlotMeter slots={slots} accessibilityLabel="" />
                <View style={styles.flex} />
                <Txt variant="small" tone={op.met ? "good" : "text"} tabular>
                  {op.met ? ORIENTATION_LABEL[op.kind].done : `${decimal(op.ects)} / ${op.required}`}
                </Txt>
              </View>
            ) : null}
          </View>
        );
      })}
      {composition.missing.map((role, index) => (
        <View key={`${role}-${index}`} style={styles.line}>
          <Txt variant="meta" tone="text" style={styles.flex}>
            {PART_SLOT_LABEL[role]}
          </Txt>
          <Txt variant="meta" tone="muted">
            {PART_MISSING}
          </Txt>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  parts: { gap: SPACE.m },
  part: { gap: SPACE.xs },
  line: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: SPACE.s, rowGap: SPACE.xs, minHeight: 20 },
  flex: { flexGrow: 1, flexShrink: 1 },
});
