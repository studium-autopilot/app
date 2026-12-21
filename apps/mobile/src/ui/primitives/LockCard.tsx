import { router } from "expo-router";
import { StyleSheet, View } from "react-native";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { ICON } from "../tokens/iconSize";
import { Txt } from "./Text";
import { RADIUS, SPACE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

export type LoginLock = "none" | "refused";

/**
 * Stands in for content that needs the Uni-Login: dashed frame, lock, title, one sentence, "Uni-Login eintragen". After the
 * university refused the stored login (`lock` "refused") it says so and offers "Neu verbinden"; `loginLock` decides when it shows.
 */
export function LockCard({ title, text, lock = "none" }: { title: string; text: string; lock?: LoginLock }) {
  const { colors } = useTheme();
  const refused = lock === "refused";
  return (
    <View style={[styles.card, { borderColor: colors.borderStrong, backgroundColor: colors.card }]}>
      <View style={styles.titleLine}>
        <Icon name="lock" size={ICON.row} color={colors.muted} />
        <Txt variant="rowTitle" style={styles.title}>
          {title}
        </Txt>
      </View>
      <Txt tone="muted">{refused ? "Die Uni hat deinen Uni-Login abgelehnt." : text}</Txt>
      <Button
        label={refused ? "Neu verbinden" : "Uni-Login eintragen"}
        variant="main"
        onPress={() => router.push("/uni-login")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, borderStyle: "dashed", borderRadius: RADIUS.card, padding: SPACE.l, gap: SPACE.m },
  titleLine: { flexDirection: "row", alignItems: "center", gap: SPACE.s },
  title: { flex: 1 },
});
