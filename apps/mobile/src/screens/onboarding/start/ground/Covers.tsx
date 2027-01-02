import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import Animated, { interpolate, useAnimatedStyle } from "react-native-reanimated";
import { displayLineHeight, SPACE, Txt, useLayout, useTheme } from "../../../../ui";
import { useNow } from "../../../model/useNow";
import { usePanoramaHead } from "../../../today/panorama/PanoramaHead";
import { useSky } from "../../../today/scene/useSky";
import { leadWidth, sideBySide } from "../../../today/todayLayout";
import { headTop, SIDE } from "../parts/place";
import type { Frame } from "../world/shots";
import type { Ending } from "./useEnding";

/** How much larger the greeting comes than it stands on Heute. */
const LARGER = 1.16;

/** The page under the road, which goes in two parts to show Heute: first what stands over this week, then the week itself. */
export function Covers({ ending, children }: { ending: Ending; children: ReactNode }) {
  const { colors } = useTheme();
  const page = { backgroundColor: colors.bg };
  return (
    <>
      <Animated.View style={[styles.band, page, { top: 0, height: ending.edge }, ending.over]} />
      <Animated.View style={[styles.band, page, { top: ending.edge, bottom: 0 }, ending.under]} />
      <Animated.View style={[StyleSheet.absoluteFill, ending.ground]} pointerEvents="none">
        {children}
      </Animated.View>
    </>
  );
}

/** Heute's greeting, which comes over the road and goes to its place in the picture's sky: the same words in the same type. */
export function Greeting({ ending, frame, name }: { ending: Ending; frame: Frame; name: string }) {
  const { colors } = useTheme();
  const { now, ms } = useNow();
  const { width, margin } = useLayout();
  const { ink } = useSky(ms).light;
  const lead = leadWidth({ width, margin, gap: SPACE.m, landscape: sideBySide(width) });
  const head = usePanoramaHead(lead, now.minute, name.trim() || undefined, 1);
  const { greets, settled, solid, upper, spot } = ending;
  const x = spot?.x ?? margin + head.inset;
  const y = spot?.y ?? frame.top + head.top;
  const begins = headTop(frame);
  const place = useAnimatedStyle(() => {
    const p = settled.value;
    return {
      opacity: Math.min(1, greets.value) * Math.min(1, solid.value * 1.5),
      transform: [
        { translateX: interpolate(p, [0, 1], [SIDE, x]) },
        { translateY: interpolate(p, [0, 1], [begins + (1 - greets.value) * 24, y]) },
        { scale: interpolate(p, [0, 1], [LARGER, 1]) },
      ],
    };
  });
  // From the page's ink to the sky's as the sky comes: a day's dark ink couldn't be read on the dark page before it.
  const page = useAnimatedStyle(() => ({ opacity: upper.value }));
  const sky = useAnimatedStyle(() => ({ opacity: 1 - upper.value }));
  const type = { fontSize: head.size, lineHeight: displayLineHeight(head.size) };
  const words = head.lines.join("\n");
  return (
    <Animated.View style={[styles.greeting, place]} pointerEvents="none" aria-hidden>
      <Animated.View style={page}>
        <Txt variant="display" hyphens={false} style={[type, { color: colors.text }]}>
          {words}
        </Txt>
      </Animated.View>
      <Animated.View style={[styles.over, sky]}>
        <Txt variant="display" hyphens={false} style={[type, { color: ink }]}>
          {words}
        </Txt>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  band: { position: "absolute", left: 0, right: 0, pointerEvents: "none" },
  over: { position: "absolute", left: 0, top: 0 },
  greeting: { position: "absolute", left: 0, top: 0, transformOrigin: "left top" },
});
