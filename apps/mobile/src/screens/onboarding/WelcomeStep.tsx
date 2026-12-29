import { StyleSheet, View } from "react-native";
import { SPACE, Txt } from "../../ui";

/** The welcome's words: what the app gives, and in one sentence why it asks questions first. */
export function WelcomeStep() {
  return (
    <View style={styles.words}>
      <View accessibilityRole="header" style={styles.headline}>
        <Txt variant="display">Stundenplan, Fristen und Unterlagen an einem Ort</Txt>
      </View>
      <Txt variant="body" tone="muted">
        Sag kurz, was du in Tübingen studierst. Stundenplan, Unterlagen und Postfach kommen mit deinem Uni-Login.
      </Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  words: { gap: SPACE.m },
  // Two even lines on an iPad instead of one and a last word.
  headline: { maxWidth: 520 },
});
