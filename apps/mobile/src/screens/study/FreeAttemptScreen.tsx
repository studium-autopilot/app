import { attemptLimits } from "@studium-autopilot/core";
import { router } from "expo-router";
import { Linking, StyleSheet, View } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { Card, DenseRow, RowGroup, Screen, SPACE, Txt } from "../../ui";
import { RuleList } from "../model/RuleList";
import { useNow } from "../model/useNow";
import { topicHref } from "../settings/topics";
import { freeAttemptGroups, improvementGroups, limitText, statePassed, type LimitText } from "./examText";

function Limit({ text }: { text: LimitText }) {
  return (
    <View style={styles.limit}>
      <Txt variant="meta" tone="muted">
        {text.label}
      </Txt>
      <Txt variant="metric">{text.value}</Txt>
      {text.lines.map((line) => (
        <Txt key={line} variant="meta">
          {`${line}.`}
        </Txt>
      ))}
    </View>
  );
}

/**
 * The Freiversuch and the Notenverbesserung (`/studium/freiversuch`): until which Staatsprüfung the student's would count, by the
 * JAPrO's own count and with what could move it, then the rule itself: what it brings, what it needs, and every reason for which
 * a semester isn't counted. Once the Staatsprüfung is passed, only what its repetition for a better grade asks for.
 */
export function FreeAttemptScreen() {
  const study = useSnapshotSelector((s) => s.study);
  const { today } = useNow();
  const limits = attemptLimits(study.profile, today);
  const url = study.catalog.sources.find((source) => source.id === "ljpa")?.url;
  const office = url ? (
    <RowGroup label="Offizielle Seiten">
      <DenseRow
        title="Staatsprüfung beim Landesjustizprüfungsamt"
        end={{ kind: "safari" }}
        onPress={() => void Linking.openURL(url)}
      />
    </RowGroup>
  ) : null;
  if (statePassed(study)) {
    return (
      <Screen head={{ title: "Notenverbesserung", back: true }}>
        <Card>
          <RuleList groups={[...improvementGroups(), ...freeAttemptGroups(limits, true)]} inset={0} />
        </Card>
        {office}
      </Screen>
    );
  }
  return (
    <Screen head={{ title: "Freiversuch", back: true }}>
      <Card label="Dein Freiversuch">
        {limits ? (
          <Limit text={limitText(limits, "freeAttempt")} />
        ) : (
          <DenseRow
            title="Studienbeginn eintragen"
            meta="Danach steht hier, bis zu welcher Staatsprüfung er zählt"
            end={{ kind: "chevron" }}
            onPress={() => router.push(topicHref("angaben"))}
          />
        )}
      </Card>
      <Card>
        <RuleList groups={freeAttemptGroups(limits)} inset={0} />
      </Card>
      <Card label={limits ? "Deine Notenverbesserung" : undefined}>
        {limits ? <Limit text={limitText(limits, "improvement")} /> : null}
        <RuleList groups={improvementGroups()} inset={0} />
      </Card>
      {office}
    </Screen>
  );
}

const styles = StyleSheet.create({ limit: { gap: SPACE.xs } });
