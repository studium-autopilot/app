/** Completion, checkpoint, and check-mode summary views for LearningSessionScreen. */
import { View } from "react-native";
import type { LearningSessionSnapshot } from "../../state/learning";
import { Button, count, Icon, ICON, interval, joinParts, Txt, useTheme } from "../../ui";
import { learningSessionStyles as styles } from "./learningSessionParts";
import { checkResult } from "./sessionText";

export interface LearningSessionDoneProps {
  snapshot: LearningSessionSnapshot;
  now: number;
  goalReached: boolean;
  onKeepGoing: () => void;
  onClose: () => void;
}

export function LearningSessionDone({ snapshot, now, goalReached, onKeepGoing, onClose }: LearningSessionDoneProps) {
  const { colors } = useTheme();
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
  if (snapshot.mode === "check") {
    return (
      <View style={styles.done}>
        <Icon name="checkmark.circle" size={ICON.hero} color={colors.good} />
        <Txt variant="section" center>
          {snapshot.done ? "Abfrage fertig." : "Gerade ist nichts abzufragen."}
        </Txt>
        <Txt tone="muted" center>
          {snapshot.done
            ? checkResult(snapshot.done, snapshot.forgotten)
            : "Gelernte Karten, die du heute noch nicht hattest, kommen hier dran."}
        </Txt>
        <Button label="Schließen" variant="recommended" onPress={onClose} />
      </View>
    );
  }
  return (
    <View style={styles.done}>
      <Icon name="checkmark.circle" size={ICON.hero} color={colors.good} />
      <Txt variant="section" center>
        {snapshot.waiting ? "Gerade nichts fällig." : snapshot.done ? "Fertig für heute." : "Heute nichts zu lernen."}
      </Txt>
      {snapshot.waiting ? (
        <Txt tone="muted" center>
          {`Nächste Karte in ${interval(Math.max(60_000, snapshot.waiting.nextAt - now))}`}
        </Txt>
      ) : snapshot.done ? (
        <Txt tone="muted" center>
          {joinParts(`${count(snapshot.done, "Karte", "Karten")} gelernt`, goalReached ? "Tagesziel erreicht" : null)}
        </Txt>
      ) : null}
      <Button label="Schließen" variant="recommended" onPress={onClose} />
    </View>
  );
}
