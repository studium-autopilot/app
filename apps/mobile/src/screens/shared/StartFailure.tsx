import { StyleSheet, View } from "react-native";
import type { AppSnapshot } from "../../state/store";
import { Txt } from "../../ui/Text";
import { SPACE } from "../../ui/theme";
import { useTheme } from "../../ui/useTheme";

const TEXT: Readonly<Record<NonNullable<AppSnapshot["failed"]>, { title: string; body: string }>> = {
  "newer-data": {
    title: "Bitte aktualisiere die App",
    body: "Deine Daten stammen von einer neueren Version der App. Mit dem nächsten Update öffnet sie sie wieder.",
  },
  storage: {
    title: "Die App kann ihre Daten nicht öffnen",
    body: "Ist der Speicher deines Geräts voll? Gib etwas Platz frei und starte die App neu.",
  },
};

/** Instead of a blank page when the database can't be opened (`AppSnapshot.failed`). */
export function StartFailure({ kind }: { kind: NonNullable<AppSnapshot["failed"]> }) {
  const { colors } = useTheme();
  const text = TEXT[kind];
  return (
    <View style={[StyleSheet.absoluteFill, styles.page, { backgroundColor: colors.bg }]}>
      <Txt variant="title500">{text.title}</Txt>
      <Txt variant="meta" tone="muted" style={styles.body}>
        {text.body}
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { alignItems: "center", justifyContent: "center", padding: SPACE.xl, gap: SPACE.s },
  body: { textAlign: "center", maxWidth: 420 },
});
