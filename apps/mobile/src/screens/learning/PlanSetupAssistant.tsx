import { StyleSheet, View } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { Button, Card, SPACE, Txt } from "../../ui";
import { unlockLabel } from "./planSetupOfferModel";
import { useHandoff } from "./useHandoff";

/**
 * Beside the bars: the assistant can still do it. On a device that can't connect one, nothing. The page works without
 * (Philip, 29.12.: no AI is no reason to have no plan).
 */
export function PlanSetupAssistant() {
  const available = useSnapshotSelector((s) => s.connector.available);
  const { linked, begin } = useHandoff();
  if (!linked.length && !available) return null;
  const only = linked.length === 1 ? linked[0]!.name : null;
  return (
    <Card>
      <Txt variant="rowTitle">{`${only ?? "Dein Assistent"} kann das für dich ausfüllen`}</Txt>
      <View style={styles.button}>
        <Button label={unlockLabel(linked)} variant="recommended" onPress={begin} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  button: { paddingTop: SPACE.xs, flexDirection: "row", flexWrap: "wrap" },
});
