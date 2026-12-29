import { StyleSheet, View } from "react-native";
import { SPACE, Txt } from "../../ui";

/**
 * The welcome's words: what the app gives, and in one sentence why it asks questions first. Opened from Obsidian's "Angaben
 * übernehmen" (`fromObsidian`), they say the answers came over ("Deine Angaben" lists them right under) and where the flashcards
 * follow, since the link carries none. When "Von Obsidian umsteigen" found no Obsidian on this device (`noObsidian`), they say so.
 */
export function WelcomeStep({ fromObsidian, noObsidian }: { fromObsidian: boolean; noObsidian: boolean }) {
  return (
    <View style={styles.words}>
      <View accessibilityRole="header" style={styles.headline}>
        <Txt variant="display">Stundenplan, Fristen und Unterlagen an einem Ort</Txt>
      </View>
      {fromObsidian ? (
        <>
          <Txt variant="body">Deine Angaben aus Obsidian sind übernommen.</Txt>
          <Txt variant="meta" tone="muted">
            Karteikarten holst du danach unter Einstellungen › Unterlagen und Daten.
          </Txt>
        </>
      ) : (
        <Txt variant="body" tone="muted" {...(noObsidian ? { accessibilityLiveRegion: "polite" as const } : {})}>
          {noObsidian
            ? "Obsidian ist auf diesem Gerät nicht installiert. Richte die App hier ein."
            : "Sag kurz, was du in Tübingen studierst. Stundenplan, Unterlagen und Postfach kommen mit deinem Uni-Login."}
        </Txt>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  words: { gap: SPACE.m },
  // Two even lines on an iPad instead of one and a last word.
  headline: { maxWidth: 520 },
});
