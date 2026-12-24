import { useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, View } from "react-native";
import { BARS } from "../../runtime/bars";
import { BarWord, PRESSED_OPACITY, RADIUS, SPACE, useTheme, withAlpha } from "../../ui";
import { BarSurface } from "./BarSurface";
import { floatShadow } from "./floatLook";
import { MarkedIcon, useNavColours } from "./NavParts";
import { barBottom, barHeight } from "./navForm";
import { barNews, useNavCounts } from "./navCounts";
import type { PagesNav } from "./usePagesNav";

/** Wider, five tabs stand too far apart for a thumb (an iPad in portrait). */
const MAX_WIDTH = 480;
/** The page fades out under the bar over this much above it. */
const FADE = 26;

/** Android lays the window out over the keyboard, so the bar would stand on it; iOS's keyboard covers the bar. */
function useBarHidden(): boolean {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "android") return undefined;
    const shown = Keyboard.addListener("keyboardDidShow", () => setHidden(true));
    const gone = Keyboard.addListener("keyboardDidHide", () => setHidden(false));
    return () => {
      shown.remove();
      gone.remove();
    };
  }, []);
  return hidden;
}

/**
 * The phone's five tabs (`bars.ts`), a capsule floating over the page at the thumb. No band runs across the screen under it
 * (Philip, 13.11.: "Black bar at the bottom of all screens need to be removed"): the page fades out instead.
 */
export function TabBar({ nav }: { nav: PagesNav }) {
  const theme = useTheme();
  const { colors } = theme;
  const { open } = useNavColours();
  const counts = useNavCounts();
  const { shell, scale, frame, marked } = nav;
  const height = barHeight(scale);
  const bottom = barBottom(frame.window.bottom);
  if (useBarHidden()) return null;
  return (
    <View pointerEvents="box-none" style={styles.place}>
      <View
        pointerEvents="none"
        style={[
          styles.fade,
          {
            height: height + bottom + FADE,
            backgroundImage: `linear-gradient(to bottom, ${withAlpha(colors.bg, 0)}, ${colors.bg} 62%)`,
          },
        ]}
      />
      <View
        role="tablist"
        aria-label="Seiten"
        style={[styles.bar, { height, marginBottom: bottom, boxShadow: floatShadow(theme) }]}
      >
        <BarSurface />
        {BARS[shell.version].tabs.map((tab) => {
          const chosen = tab.key === marked.key;
          const { mark, spoken } = barNews(tab, { ...shell, counts });
          return (
            <Pressable
              key={tab.key}
              onPress={() => nav.onBar(tab)}
              accessibilityRole="tab"
              accessibilityLabel={spoken}
              accessibilityState={{ selected: chosen }}
              aria-selected={chosen}
              style={({ pressed }) => [
                styles.tab,
                chosen ? { backgroundColor: open } : null,
                pressed ? { opacity: PRESSED_OPACITY } : null,
              ]}
            >
              <MarkedIcon {...tab} size={scale > 1.1 ? 27 : 24} open={chosen} mark={mark} />
              <BarWord size={10.5 * scale} strong={chosen} colour={chosen ? colors.accentText : colors.muted}>
                {tab.label}
              </BarWord>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  place: { position: "absolute", left: 0, right: 0, bottom: 0, alignItems: "center", paddingHorizontal: SPACE.m },
  fade: { position: "absolute", left: 0, right: 0, bottom: 0 },
  bar: { width: "100%", maxWidth: MAX_WIDTH, flexDirection: "row", padding: 4, borderRadius: RADIUS.pill },
  tab: {
    flex: 1,
    minWidth: 0,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
    gap: 1,
  },
});
