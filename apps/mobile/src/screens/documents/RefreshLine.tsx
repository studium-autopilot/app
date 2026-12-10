import { StyleSheet, View } from "react-native";
import { useActions, useSnapshot } from "../../state/store";
import { Button } from "../../ui/Button";

import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useNow } from "../model/useNow";
import { refreshFact } from "./refreshFact";

/**
 * The state as a fact ("Aktualisiert 14:32", or the problem in warn) and "Aktualisieren" with its progress in place; `inline`
 * at its own width, at the end of a head's line. A quiet button: it belongs to the Unterlagen, the page's last level (review
 * 13.11.: framed, it was the first screen's most framed control).
 */
export function RefreshLine({ scope = "documents", inline = false }: { scope?: "all" | "documents"; inline?: boolean }) {
  const { connections } = useSnapshot();
  const actions = useActions();
  const { today } = useNow();
  const refresh = connections.refresh;
  const text = refreshFact(connections, today);
  return (
    <View style={styles.line}>
      <Txt variant="meta" tone={refresh.problem && !refresh.running ? "warn" : "muted"} style={inline ? null : styles.text} tabular>
        {text}
      </Txt>
      <Button label="Aktualisieren" icon="arrow.clockwise" variant="quiet" small busy={refresh.running} onPress={() => void actions.refresh(scope)} />
    </View>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.m },
  text: { flex: 1 },
});
