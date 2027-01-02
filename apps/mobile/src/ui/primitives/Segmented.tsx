import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { BADGE_PAD, NewsBadge } from "./NewsBadge";
import { SelectionRing } from "./SelectionRing";
import { textScale, Txt } from "./Text";
import { textWidth } from "../text/textWidth";
import { enclosing } from "../tokens/radius";
import { RADIUS, TAP, TYPE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

export interface SegmentOption<K extends string> {
  key: K;
  label: string;
  /** Small count after the label; nothing at 0. */
  count?: number;
  /**
   * What is new inside, as a badge on the `info` tint after the label (new is `info` everywhere), read as "4 neu"; nothing at 0.
   * The module page's "Unterlagen".
   */
  news?: number;
}

/**
 * 2–5 options without sub-texts; the chosen one on the `selection` tone, not the accent's fill: a control that shows a state
 * leaves the cobalt to the screen's main action. A ring marks it in both colour sets (`SelectionRing`): the tone alone stands
 * too close to the track. A segment is a whole tap target high (`TAP`). The others are written in `muted`, so the chosen label is the strongest in the row. Segments are as wide as
 * their label, the rest shared evenly. Where the labels don't fit side by side at their size (large text sizes on a phone:
 * "Frage · Antwort", "Beidseitig", "Lückentext"), the segments stand one under the other, each across the track. Five would
 * fill half a phone's screen that way, so they stand in two lines first, where both fit.
 */
export function Segmented<K extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly SegmentOption<K>[];
  value: K;
  onChange: (key: K) => void;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [lines, setLines] = useState<ReturnType<typeof segmentLines>>("one");
  const stacked = lines === "each";
  const size = TYPE.meta * textScale("meta", fontScale);
  const segment = (option: SegmentOption<K>) => {
    const selected = option.key === value;
    return (
      <Pressable
        key={option.key}
        accessibilityRole="tab"
        accessibilityState={{ selected }}
        accessibilityLabel={option.news ? `${option.label}, ${option.news} neu` : undefined}
        onPress={() => {
          if (selected) return;
          void Haptics.selectionAsync();
          onChange(option.key);
        }}
        style={[
          styles.segment,
          stacked ? styles.stackedSegment : null,
          selected ? { backgroundColor: colors.selection } : null,
        ]}
      >
        <Txt variant="meta" tone={selected ? "onSelection" : "muted"} fit style={styles.label}>
          {option.label}
          {option.count ? (
            <Txt variant="meta" tone={selected ? "onSelection" : "muted"} tabular>
              {` ${option.count}`}
            </Txt>
          ) : null}
        </Txt>
        {option.news ? <NewsBadge news={option.news} /> : null}
        {selected ? <SelectionRing radius={SEGMENT_RADIUS} /> : null}
      </Pressable>
    );
  };
  return (
    <View
      style={[
        styles.track,
        lines === "one" ? null : styles.stacked,
        { backgroundColor: colors.surface2, borderColor: colors.border },
      ]}
      accessibilityRole="tablist"
      onLayout={(e) => setLines(segmentLines(options, size, e.nativeEvent.layout.width))}
    >
      {lines === "two"
        ? twoRows(options).map((row) => (
            <View key={row[0]?.key} style={styles.line}>
              {row.map(segment)}
            </View>
          ))
        : options.map(segment)}
    </View>
  );
}

/** Five in two rows, the longer one first. */
const twoRows = <O,>(options: readonly O[]) => {
  const half = Math.ceil(options.length / 2);
  return [options.slice(0, half), options.slice(half)];
};

/** How the segments stand in a track this wide: in one row, more than four in two, or each on its own. */
export function segmentLines(
  options: readonly Omit<SegmentOption<string>, "key">[],
  size: number,
  width: number,
): "one" | "two" | "each" {
  // The labels side by side as `Txt` draws them now, with their segments' padding, the gaps and the track's own.
  const badge = (news: number) => textWidth(String(news), "semibold", size) + 2 * BADGE_PAD + BADGE_GAP;
  const need = (row: typeof options) =>
    row.reduce(
      (sum, o) =>
        sum +
        textWidth(o.count ? `${o.label} ${o.count}` : o.label, "semibold", size) +
        (o.news ? badge(o.news) : 0) +
        2 * SEGMENT_PAD,
      0,
    ) +
    GAP * (row.length - 1) +
    2 * (TRACK_PAD + StyleSheet.hairlineWidth);
  if (need(options) <= width) return "one";
  return options.length > MOST_STACKED && twoRows(options).every((row) => need(row) <= width) ? "two" : "each";
}

const SEGMENT_RADIUS = RADIUS.day;
/** The badge's distance from the label. */
const BADGE_GAP = 6;
/** How far a segment lies in from the track's outer edge: its padding and its hairline frame. */
const TRACK_PAD = 2;
/** So many segments stand one under the other at most, before two lines are tried. */
const MOST_STACKED = 4;
/** Between two segments, and a segment's label from its edges. */
const GAP = 2;
const SEGMENT_PAD = 6;

const styles = StyleSheet.create({
  // Concentric: the track's curve runs at the same distance round the chosen segment's.
  track: {
    flexDirection: "row",
    borderRadius: enclosing(SEGMENT_RADIUS, TRACK_PAD + StyleSheet.hairlineWidth),
    borderWidth: StyleSheet.hairlineWidth,
    padding: TRACK_PAD,
    gap: GAP,
  },
  stacked: { flexDirection: "column" },
  line: { flexDirection: "row", gap: GAP },
  segment: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: "auto",
    minHeight: TAP,
    borderRadius: SEGMENT_RADIUS,
    flexDirection: "row",
    gap: BADGE_GAP,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: SEGMENT_PAD,
  },
  stackedSegment: { flexGrow: 0 },
  label: { fontWeight: "600" },
});
