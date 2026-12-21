import { StyleSheet, View } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import type { FileRow } from "../../state/documents";
import { Button, SPACE, Txt } from "../../ui";
import { selectionLine } from "./selectionText";
import { useFileActions } from "./useFileActions";

/** Above a list in selection mode: how many are chosen, Teilen and Als gelesen markieren. */
export function SelectionBar({
  chosen,
  onSelected,
}: {
  chosen: readonly FileRow[];
  onSelected: (ids: ReadonlySet<string>) => void;
}) {
  const actions = useFileActions();
  return (
    <View style={styles.bar}>
      <Txt variant="meta" tone="muted" style={styles.flex}>
        {selectionLine(chosen.length, desktopScreens())}
      </Txt>
      <Button
        label="Teilen"
        icon="square.and.arrow.up"
        small
        variant="recommended"
        disabled={!chosen.length}
        onPress={() => void actions.share(chosen)}
      />
      <Button
        label="Als gelesen markieren"
        small
        disabled={!chosen.length}
        onPress={() => void actions.seen(chosen).then(() => onSelected(new Set()))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: SPACE.s, flexWrap: "wrap" },
  flex: { flex: 1, minWidth: 120 },
});
