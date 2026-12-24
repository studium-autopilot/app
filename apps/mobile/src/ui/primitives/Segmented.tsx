import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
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
 * 2–4 options without sub-texts; the chosen one on the `selection` tone, not the accent's fill: a control that shows a state
 * leaves the cobalt to the screen's main action. A ring marks it in both colour sets (`SelectionRing`): the tone alone stands
 * too close to the track. A segment is a whole tap target high (`TAP`). The others are written in `muted`, so the chosen label is the strongest in the row. Segments are as wide as
 * their label, the rest shared evenly. Where the labels don't fit side by side at their size (large text sizes on a phone:
 * "Frage · Antwort", "Beidseitig", "Lückentext"), the segments stand one under the other, each across the track.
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
  const [stacked, setStacked] = useState(false);
  // The labels side by side as `Txt` draws them now, with their segments' padding, the gaps and the track's own.
  const size = TYPE.meta * textScale("meta", fontScale);
  const badge = (news: number) => textWidth(String(news), "semibold", size) + 2 * BADGE_PAD + BADGE_GAP;
  const labels = options.reduce(
    (sum, o) =>
      sum +
      textWidth(o.count ? `${o.label} ${o.count}` : o.label, "semibold", size) +
      (o.news ? badge(o.news) : 0) +
      2 * SEGMENT_PAD,
    0,
  );
  const need = labels + GAP * (options.length - 1) + 2 * (TRACK_PAD + StyleSheet.hairlineWidth);
  return (
    <View
      style={[
        styles.track,
        stacked ? styles.stacked : null,
        { backgroundColor: colors.surface2, borderColor: colors.border },
      ]}
      accessibilityRole="tablist"
      onLayout={(e) => setStacked(need > e.nativeEvent.layout.width)}
    >
      {options.map((option) => {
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
      })}
    </View>
  );
}

/** "4" on the `info` tint after a segment's label, its words in `info` as "neu" is written everywhere. */
function NewsBadge({ news }: { news: number }) {
  const theme = useTheme();
  const fill = theme.tint(theme.colors.info, "soft", theme.colors.card);
  return (
    <View style={[styles.badge, { backgroundColor: fill }]} accessible={false}>
      <Txt variant="meta" tabular style={[styles.label, { color: theme.ink(theme.colors.info, fill) }]}>
        {String(news)}
      </Txt>
    </View>
  );
}

const SEGMENT_RADIUS = RADIUS.day;
/** The badge's padding at its sides, and its distance from the label. */
const BADGE_PAD = 6;
const BADGE_GAP = 6;
/** How far a segment lies in from the track's outer edge: its padding and its hairline frame. */
const TRACK_PAD = 2;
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
  // A pill: half its height round, at any text size (`RADIUS.pill`).
  badge: { borderRadius: RADIUS.pill, paddingHorizontal: BADGE_PAD, minWidth: 20, alignItems: "center" },
  stackedSegment: { flexGrow: 0 },
  label: { fontWeight: "600" },
});
