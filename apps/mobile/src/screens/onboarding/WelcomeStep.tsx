import { useEffect, useRef } from "react";
import { Animated, Easing, Image, StyleSheet, View } from "react-native";
import { Txt } from "../../ui/Text";
import { appIconRadius } from "../../ui/radius";
import { SPACE } from "../../ui/theme";
import { useLayout } from "../../ui/useLayout";
import { useReduceMotion } from "../../ui/useReduceMotion";

import ICON from "../../../assets/icon.png";

/** The icon on a phone and an iPad: a step under the home screen's, so the word mark under it leads. */
const ICON_SIZE = { compact: 72, regular: 88 } as const;
/** How far each part rises as it comes in, and how long it takes; the next one starts a little later. */
const RISE = 14;
const ENTER_MS = 520;
const STAGGER_MS = 90;

/**
 * The welcome: the app's icon, its name as a word mark in the serif, one name to a line, and who the app is for. Nothing to do
 * here but start, so nothing else to read. The first start's one orchestrated moment: the three come in one after the other,
 * rising a little; under Reduce Motion they are simply there.
 * Opened from Obsidian's "Angaben übernehmen" (`fromObsidian`), the last line says the answers came over ("Deine Angaben" lists
 * them) and where the flashcards follow, since the link carries none. When "Von Obsidian umsteigen" found no Obsidian on this
 * device (`noObsidian`), the last line says so, and the student sets up here.
 */
export function WelcomeStep({ fromObsidian = false, noObsidian = false }: { fromObsidian?: boolean; noObsidian?: boolean }) {
  const { regular } = useLayout();
  const reduce = useReduceMotion();
  const parts = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (reduce) {
      for (const part of parts) part.setValue(1);
      return;
    }
    Animated.stagger(
      STAGGER_MS,
      parts.map((part) => Animated.timing(part, { toValue: 1, duration: ENTER_MS, easing: Easing.out(Easing.cubic), useNativeDriver: true })),
    ).start();
  }, [parts, reduce]);
  const enter = (part: Animated.Value) => ({
    opacity: part,
    transform: [{ translateY: part.interpolate({ inputRange: [0, 1], outputRange: [RISE, 0] }) }],
  });
  const size = regular ? ICON_SIZE.regular : ICON_SIZE.compact;
  return (
    <View style={styles.welcome}>
      <Animated.View style={enter(parts[0] as Animated.Value)}>
        <Image source={ICON} style={{ width: size, height: size, borderRadius: appIconRadius(size) }} accessibilityIgnoresInvertColors />
      </Animated.View>
      <Animated.View style={[styles.mark, enter(parts[1] as Animated.Value)]} accessible accessibilityRole="header" accessibilityLabel="Studium Autopilot">
        <Txt variant="hero">Studium</Txt>
        <Txt variant="hero">Autopilot</Txt>
      </Animated.View>
      <Animated.View style={[styles.lines, enter(parts[2] as Animated.Value)]}>
        {fromObsidian ? (
          <>
            <Txt variant="body">Deine Angaben aus Obsidian sind übernommen.</Txt>
            <Txt variant="meta" tone="muted">
              Karteikarten holst du danach unter Karteikarten › Aus Obsidian übernehmen.
            </Txt>
          </>
        ) : (
          <>
            <Txt variant="body" tone="muted">
              Für Wirtschaftswissenschaft an der Uni Tübingen
            </Txt>
            {noObsidian ? (
              <Txt variant="meta" tone="muted">
                Obsidian ist auf diesem Gerät nicht installiert. Richte die App hier ein.
              </Txt>
            ) : null}
          </>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  welcome: { gap: SPACE.xl, alignItems: "flex-start" },
  mark: { gap: 0 },
  lines: { gap: SPACE.xs },
});
