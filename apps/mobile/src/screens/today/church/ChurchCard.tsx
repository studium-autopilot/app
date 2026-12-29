import type { EctsSummary, IsoDate } from "@studium-autopilot/core";
import { useIsFocused } from "expo-router/react-navigation";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { openPage } from "../../../runtime/navigation";
import { useSnapshotSelector } from "../../../state/store";
import {
  decimal,
  ects as ectsText,
  orientationLine,
  PRESSED_OPACITY,
  RADIUS,
  SPACE,
  Txt,
  useLayout,
  useReduceMotion,
  useTheme,
} from "../../../ui";
import { useNow } from "../../model/useNow";
import { useSky } from "../scene/useSky";
import { churchFrame } from "./churchFrame";
import { ChurchScene } from "./ChurchScene";
import { laidStones } from "./stones";
import { useNewStones } from "./useNewStones";
import { waitingModules } from "./waiting";

/** Up to this text size the words fit into the sky; larger ones stand under the picture. */
const SKY_TEXT = 1.15;
/** Narrower, an iPad's large number would run into the tower. */
const NARROW = 220;

export interface ChurchCardProps {
  ects: EctsSummary;
  today: IsoDate;
  /** The card's width in its first frame; then it is measured. */
  width: number;
  /** The picture's height at least; it fills a taller row. */
  height: number;
}

/**
 * Heute's ECTS: the Stiftskirche, one stone for every credit (`stones.ts`). What is still to come stands in the air as the
 * master builder's drawing, the semester's modules wait beside it as hewn blocks, and new credits fall into place.
 */
export function ChurchCard({ ects, today, width, height }: ChurchCardProps) {
  const study = useSnapshotSelector((s) => s.study);
  const { colors } = useTheme();
  const { regular, pad } = useLayout();
  const { fontScale } = useWindowDimensions();
  const { ms, now } = useNow();
  const sky = useSky(ms);
  const focused = useIsFocused();
  const still = useReduceMotion();
  const [size, setSize] = useState({ width, height });
  const frame = useMemo(() => churchFrame(size.width, size.height), [size]);
  const waiting = useMemo(() => waitingModules(study, today), [study, today]);
  const { shown, falling, onLanded } = useNewStones(laidStones(ects.earned, ects.total, ects.complete), focused, still);
  const inSky = fontScale <= SKY_TEXT;
  const ink = inSky ? { color: sky.light.ink } : null;
  const state = ects.complete ? "alles geschafft" : ects.orientation ? orientationLine(ects.orientation) : null;
  return (
    <Pressable
      onPress={() => openPage("/studium")}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.frame, opacity: pressed ? PRESSED_OPACITY : 1 },
      ]}
    >
      <View
        style={[styles.picture, { minHeight: height }]}
        onLayout={(event) => {
          const { width: w, height: h } = event.nativeEvent.layout;
          const next = { width: Math.round(w), height: Math.round(h) };
          setSize((last) => (last.width === next.width && last.height === next.height ? last : next));
        }}
      >
        {/* Out of the flow, or the picture would hold the card at the height it was first drawn in. */}
        <View style={styles.scene}>
          <ChurchScene
            frame={frame}
            sky={sky}
            laid={shown}
            waiting={waiting}
            minute={now.minute}
            falling={falling}
            onLanded={onLanded}
            moving={focused && !still}
          />
        </View>
      </View>
      <View style={inSky ? [styles.inSky, { left: pad }] : { padding: pad }}>
        <Txt variant={regular && size.width < NARROW ? "area" : "metric"} tabular style={ink}>
          {ectsText(ects.earned)}
        </Txt>
        <Txt variant="meta" weight="medium" style={ink}>{`von ${decimal(ects.total)}`}</Txt>
        {state ? (
          <Txt variant="meta" weight="medium" style={ink}>
            {state}
          </Txt>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, minWidth: 0, borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  picture: { flexGrow: 1 },
  scene: { position: "absolute", left: 0, top: 0 },
  inSky: { position: "absolute", top: SPACE.s, pointerEvents: "none" },
});
