import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { LOOK_TRIAL, TODAY_LOOK, TODAY_LOOKS } from "../../runtime/todayLooks";
import { useActions, useSnapshotSelector } from "../../state/store";
import { Card, RowGroup, Segmented, SettingRow, SPACE, Txt, useLayout } from "../../ui";

/** Only on the branch trial/heute: which of Heute's designs this device shows, at once and until the next choice, and its other days. */
export function LookTrial() {
  const actions = useActions();
  const chosen = useSnapshotSelector((s) => s.settings.todayLook) ?? TODAY_LOOK;
  const { regular } = useLayout();
  if (!LOOK_TRIAL || regular) return null;
  return (
    <View style={styles.rows}>
      <Card>
        <Txt variant="title500">Heute (Test)</Txt>
        <Segmented options={TODAY_LOOKS} value={chosen} onChange={(look) => void actions.settings.setTodayLook(look)} />
        <Txt tone="muted">Ändert nur die Seite Heute auf dem iPhone.</Txt>
      </Card>
      <RowGroup>
        <SettingRow
          symbol="calendar"
          title="Beispieltage (Test)"
          detail="Heute an acht Tagen mit erfundenen Daten. Deine bleiben, wie sie sind."
          active
          onPress={() => router.push("/beispieltage")}
        />
      </RowGroup>
    </View>
  );
}

const styles = StyleSheet.create({ rows: { gap: SPACE.m } });
