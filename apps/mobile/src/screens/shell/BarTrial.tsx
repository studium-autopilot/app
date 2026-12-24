import { StyleSheet, View } from "react-native";
import { BAR_VERSION, type BarVersion } from "../../runtime/bars";
import { openSettingsIn } from "../../runtime/navigation";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Card, Segmented, SPACE, Txt } from "../../ui";

const VERSIONS: readonly { key: BarVersion; label: string }[] = [
  { key: "a", label: "A" },
  { key: "b", label: "B" },
  { key: "c", label: "C" },
];

/** Only on the branch trial/tabs: which of the bar's versions this device shows, at once and until the next choice. */
export function BarTrial() {
  const actions = useActions();
  const chosen = useSnapshotSelector((s) => s.settings.barVersion) ?? BAR_VERSION;
  return (
    <Card>
      <View style={styles.row}>
        <Txt variant="title500" style={styles.name}>
          Tabs (Test)
        </Txt>
        <View style={styles.versions}>
          <Segmented
            options={VERSIONS}
            value={chosen}
            onChange={(version) => {
              void actions.settings.setBarVersion(version);
              openSettingsIn(version);
            }}
          />
        </View>
      </View>
      <Txt tone="muted">Ändert die fünf Tabs. Die Seitenleiste bleibt gleich.</Txt>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: SPACE.m },
  name: { flexGrow: 1 },
  versions: { width: 168 },
});
