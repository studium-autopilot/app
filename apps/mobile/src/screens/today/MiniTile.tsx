import type { ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import {
  type Category,
  CATEGORY_EDGE,
  CategoryEdge,
  keepParts,
  LINE_GAP,
  type PageColours,
  PRESSED_OPACITY,
  ProgressBar,
  RADIUS,
  SPACE,
  textScale,
  tileColours,
  Txt,
  TYPE,
  useLineRoom,
  useTheme,
} from "../../ui";

interface MiniTileProps {
  label: string;
  category?: Category;
  /** Instead of a category: the colours of the page it belongs to. */
  page?: PageColours;
  /** Something waits for the student (a deadline within a week): tinted, as the iPad's tile. */
  warn?: boolean;
  /** A text value, at most two lines. */
  title?: string;
  /** A short value in the serif, with an optional smaller unit after it ("0" "/ 180", "1. FS" "WS 2026/27"). */
  value?: string;
  unit?: string;
  sub?: string;
  /** Share 0–1, as a thin bar beside the label. */
  bar?: number;
  /** One of two tiles in a row. */
  half?: boolean;
  onPress?: () => void;
}

/** A tile of Heute on an iPhone, at Obsidian's density (`TodayGlance`). */
export function MiniTile({
  label,
  category = "neutral",
  page,
  warn,
  title,
  value,
  unit,
  sub,
  bar,
  half,
  onPress,
}: MiniTileProps) {
  const {
    background,
    border,
    edge,
    label: labelColour,
    bar: barColour,
  } = tileColours(useTheme(), category, warn === true, page);
  const { fontScale } = useWindowDimensions();
  const line = useLineRoom(sub ? [{ text: sub }] : [], TYPE.meta * textScale("meta", fontScale));
  const frame = warn ? 1 : StyleSheet.hairlineWidth;
  const body: ReactNode = (
    <View
      style={[
        styles.tile,
        {
          backgroundColor: background,
          borderColor: border,
          borderTopColor: edge,
          borderWidth: frame,
          paddingTop: SPACE.s + CATEGORY_EDGE - frame,
        },
      ]}
    >
      <CategoryEdge color={edge} frame={frame} />
      <View style={styles.head}>
        <Txt
          variant="caps"
          tone="muted"
          numberOfLines={bar === undefined ? 2 : 1}
          style={labelColour ? { color: labelColour } : null}
        >
          {label}
        </Txt>
        {bar !== undefined ? (
          <View style={styles.bar}>
            <ProgressBar share={bar} height={4} color={barColour} />
          </View>
        ) : null}
      </View>
      {title !== undefined ? <Txt variant="denseTitle">{title}</Txt> : null}
      {value !== undefined ? (
        <View style={styles.value}>
          <Txt variant="section" tabular numberOfLines={2}>
            {value}
          </Txt>
          {unit ? (
            <Txt variant="meta" tone="muted" numberOfLines={1} style={styles.unit}>
              {unit}
            </Txt>
          ) : null}
        </View>
      ) : null}
      {sub ? (
        // Breaks only between its parts ("16 / Karten" stood on two lines, review o1), between words where a part is wider than
        // the tile ("noch nichts abgehak/t" on the narrowest iPhone and at large text sizes).
        <View onLayout={line.onLayout}>
          <Txt variant="meta" tone="muted">
            {keepParts(sub, undefined, line.room())}
          </Txt>
        </View>
      ) : null}
    </View>
  );
  if (!onPress) return <View style={half ? styles.half : null}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [half ? styles.half : null, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      {body}
    </Pressable>
  );
}

/** Two tiles a row. */
export function TilePair({ children }: { children: ReactNode }) {
  return <View style={styles.pair}>{children}</View>;
}

const styles = StyleSheet.create({
  pair: { flexDirection: "row", gap: SPACE.s },
  // Only across a row: in the page's column a flex basis of 0 would take the full-width tile's height.
  half: { flex: 1, minWidth: 0 },
  tile: {
    flexGrow: 1,
    borderRadius: RADIUS.card,
    paddingHorizontal: SPACE.m,
    paddingBottom: SPACE.s,
    gap: LINE_GAP,
    overflow: "hidden",
  },
  head: { flexDirection: "row", alignItems: "center", gap: SPACE.s, minHeight: 16 },
  // The bar sits on the label's line, as in Obsidian's tiles; its own top margin is dropped there.
  bar: { flex: 1, marginTop: -4 },
  value: { flexDirection: "row", alignItems: "baseline", gap: 5, flexWrap: "wrap" },
  unit: { flexShrink: 1 },
});
