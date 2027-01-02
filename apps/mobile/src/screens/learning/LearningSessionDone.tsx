/** What a session says when no card is left: finished, waiting, at the daily goal, or the end of a check or of Üben. */
import { fromDayNumber, learningDay } from "@studium-autopilot/core";
import { View } from "react-native";
import type { LearningSessionSnapshot } from "../../state/learning";
import { useSnapshotSelector } from "../../state/store";
import { Button, count, Icon, ICON, Txt, useTheme } from "../../ui";
import { useNow } from "../model/useNow";
import { learningSessionStyles as styles } from "./learningSessionParts";
import { doneHead, doneLines, moreLabel, type SessionScope } from "./sessionText";

export interface LearningSessionDoneProps {
  snapshot: LearningSessionSnapshot;
  scope: SessionScope;
  now: number;
  goalReached: boolean;
  onKeepGoing: () => void;
  onGoOn: () => void;
  onClose: () => void;
}

export function LearningSessionDone({
  snapshot,
  scope,
  now,
  goalReached,
  onKeepGoing,
  onGoOn,
  onClose,
}: LearningSessionDoneProps) {
  const { colors } = useTheme();
  const { ms } = useNow();
  const learning = useSnapshotSelector((s) => s.learning);
  const today = fromDayNumber(learningDay(ms, learning.options.dayStartHour));
  if (snapshot.checkpoint && snapshot.goal) {
    return (
      <View style={styles.done}>
        <Icon name="flag.checkered" size={ICON.hero} color={colors.good} />
        <Txt variant="section" center>
          Tagesziel erreicht.
        </Txt>
        <Txt tone="muted" center>
          {`Heute ${count(snapshot.goal.today, "Karte", "Karten")} gelernt. Noch ${count(snapshot.remaining, "Karte", "Karten")} für heute; was offen bleibt, wartet bis morgen.`}
        </Txt>
        <View style={styles.choices}>
          <Button label="Weiter lernen" variant="recommended" wide onPress={onKeepGoing} />
          <Button label="Für heute beenden" wide onPress={onClose} />
        </View>
      </View>
    );
  }
  const { due } = learning;
  const lines = doneLines(snapshot, {
    scope,
    now,
    today,
    goalReached,
    elsewhere: due.new + due.review + due.learning + learning.laterToday,
    next: learning.nextDay(),
  });
  return (
    <View style={styles.done}>
      <Icon name="checkmark.circle" size={ICON.hero} color={colors.good} />
      <Txt variant="section" center>
        {doneHead(snapshot, scope)}
      </Txt>
      {lines.map((line) => (
        <Txt key={line} tone="muted" center>
          {line}
        </Txt>
      ))}
      <View style={styles.choices}>
        <Button label="Schließen" variant="recommended" wide onPress={onClose} />
        {snapshot.more ? <Button label={moreLabel(snapshot.more)} wide onPress={onGoOn} /> : null}
      </View>
    </View>
  );
}
