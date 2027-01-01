import { StyleSheet, View } from "react-native";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Button, SPACE, Txt } from "../../ui";
import { useNow } from "../model/useNow";
import { refreshFact } from "./refreshFact";

/**
 * The state as a fact ("Aktualisiert 14:32", or the problem in warn) and "Aktualisieren" with its progress in place. A quiet
 * button: it belongs to the Unterlagen, the page's last level (review 13.11.: framed, it was the first screen's most framed control).
 */
export function RefreshLine() {
  const connections = useSnapshotSelector((s) => s.connections);
  const actions = useActions();
  const { today } = useNow();
  const refresh = connections.refresh;
  const running = refresh.running && !refresh.silent;
  const text = refreshFact(connections, today);
  return (
    <View style={styles.line}>
      <Txt variant="meta" tone={refresh.problem && !running ? "warn" : "muted"} style={styles.text} tabular>
        {text}
      </Txt>
      <Button
        label="Aktualisieren"
        icon="arrow.clockwise"
        variant="quiet"
        small
        busy={running}
        onPress={() => void actions.account.refresh("documents")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  text: { flex: 1 },
});
