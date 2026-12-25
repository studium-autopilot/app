import { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { withAlpha } from "../tokens/colour";
import { BAND_FADE, headTop, sheetCoverEnd } from "../tokens/layout";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";
import { useBandColour } from "./bandColour";

/**
 * The pages have no native bar, so they scroll under the status bar: this band in the page colour keeps the clock readable and
 * ends in a short fade (cut sharp, a card's header showed as half a line under the clock, 11.11.). The fade ends where a page's
 * head begins (`headTop`), so at rest the head lies clear of it.
 *
 * `covered`: a sheet is up; on a phone the band then fades over the head too (`sheetCoverEnd`), as a native bar's empty row
 * would show above a sheet. A page whose own colour reaches the top edge gives the band that colour (`setBandColour`).
 */
export function StatusBand({ covered }: { covered: boolean }) {
  const { colors } = useTheme();
  const own = useBandColour();
  const { regular } = useLayout();
  const insets = useSafeAreaInsets();
  const end = headTop(insets.top, regular);
  const coverEnd = sheetCoverEnd(insets.top, regular);
  const shown = covered && coverEnd > 0;
  const cover = useRef(new Animated.Value(shown ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(cover, { toValue: shown ? 1 : 0, duration: 200, useNativeDriver: true }).start();
  }, [shown, cover]);
  return (
    <>
      <View pointerEvents="none" style={[styles.band, { height: end, backgroundImage: fade(own ?? colors.bg, end) }]} />
      <Animated.View
        pointerEvents="none"
        style={[styles.band, { height: coverEnd, opacity: cover, backgroundImage: fade(colors.bg, coverEnd) }]}
      />
    </>
  );
}

/** The page colour down to `end`, its last `BAND_FADE` points fading out. */
function fade(colour: string, end: number): string {
  return `linear-gradient(to bottom, ${colour} ${Math.max(0, end - BAND_FADE)}px, ${withAlpha(colour, 0)} ${end}px)`;
}

const styles = StyleSheet.create({
  band: { position: "absolute", top: 0, left: 0, right: 0 },
});
