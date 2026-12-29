import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { keepParts } from "../text/format";
import { ProgressBar } from "../charts/ProgressBar";
import { Txt } from "./Text";
import { CATEGORY_EDGE, PRESSED_OPACITY, RADIUS, SPACE, TYPE, TYPE_COMPACT, type Category } from "../tokens/theme";
import type { PageColours } from "../tokens/pageColours";
import { tileColours } from "../tokens/tileColours";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";

/** A sub-line's parts up to this many letters stay whole: a part wider than the tile broke before its "·" (iPad portrait). */
const TILE_KEEP = 16;

export interface TileProps {
  label: string;
  /** A label the app didn't choose the length of: it takes a second line instead of shrinking into one. */
  labelWraps?: boolean;
  value: string;
  /** Smaller value text for long values (a title instead of a number). */
  valueSmall?: boolean;
  /** At most one sub-line with new information; it never breaks before a " · " (`keepParts`), so its caller leaves it as it is. */
  sub?: string;
  /** Share 0–1 for an optional bar. */
  bar?: number;
  /** What the tile is about: its label and bar in that colour, its top edge in the colour's framing line. */
  category?: Category;
  /** Instead of a category: the colours of the page it belongs to. */
  page?: PageColours;
  /** The one tile where something waits for the student. */
  highlight?: "warn";
  onPress?: () => void;
}

/** A metric: label, value in the display font, one sub-line, optional bar; a top edge in the colour of its category. */
export function Tile({
  label,
  labelWraps,
  value,
  valueSmall,
  sub,
  bar,
  category = "neutral",
  page,
  highlight,
  onPress,
}: TileProps) {
  const theme = useTheme();
  // Its text is never cut, at any size ("…" nowhere, Philip); at accessibility text sizes the tile is twice as wide (TileGrid).
  const { regular, pad } = useLayout();
  const tinted = highlight === "warn";
  const { background, border, edge, label: labelColour, bar: barColour } = tileColours(theme, category, tinted, page);
  const frame = tinted ? 1 : StyleSheet.hairlineWidth;
  const [inner, setInner] = useState(0);
  const size = valueSmall ? fittingSize(value, inner, regular ? TYPE.section : TYPE_COMPACT.section) : null;
  const body = (
    <View
      onLayout={valueSmall ? (e) => setInner(e.nativeEvent.layout.width - 2 * pad) : undefined}
      style={[
        styles.tile,
        {
          padding: pad,
          paddingTop: pad + CATEGORY_EDGE - frame,
          backgroundColor: background,
          borderColor: border,
          borderTopColor: edge,
          borderWidth: frame,
        },
      ]}
    >
      <CategoryEdge color={edge} frame={frame} />
      <Txt
        variant="caps"
        tone="muted"
        fit={labelWraps ? undefined : 0.75}
        style={labelColour ? { color: labelColour } : null}
      >
        {label}
      </Txt>
      <Txt
        variant={valueSmall ? "section" : "metric"}
        tone="text"
        tabular
        style={size ? { fontSize: size, lineHeight: Math.round(size * 1.3) } : null}
      >
        {value}
      </Txt>
      {sub ? (
        <Txt variant="meta" tone="muted">
          {keepParts(sub, TILE_KEEP)}
        </Txt>
      ) : null}
      {bar !== undefined ? <ProgressBar share={bar} color={barColour} /> : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.press, { opacity: pressed ? PRESSED_OPACITY : 1 }]}
    >
      {body}
    </Pressable>
  );
}

/**
 * A tile's 3 pt top edge in its category's colour: a bar across the top that the tile's rounded corners clip, so it runs
 * straight to them. As a top border it thinned along the corners' curve to nothing, a crescent (review o2). It lies over the
 * tile's `frame` (its border width), so the edge stays 3 pt; the tile clips (`overflow: hidden`) and leaves that much more
 * padding on top, so its content sits where it did. The frame's top takes the edge's colour: with one colour all round, iOS
 * draws the frame over the tile's children, a grey hairline across the bar.
 */
export function CategoryEdge({ color, frame }: { color: string; frame: number }) {
  return (
    <View
      pointerEvents="none"
      style={[styles.edge, { backgroundColor: color, top: -frame, left: -frame, right: -frame }]}
    />
  );
}

/**
 * A title as the value ("TCP-Kurse: 3. Belegungszeitraum") wraps at spaces; a word longer than the tile is wide would break in
 * the middle, so the serif gets smaller until the longest word fits (Vollkorn Medium runs up to about 0.6 em per letter).
 */
function fittingSize(value: string, width: number, section: number): number | null {
  if (width <= 0) return null;
  const longest = Math.max(...value.split(/\s+/).map((word) => word.length));
  const size = Math.floor(width / (longest * 0.6));
  return size >= section ? null : Math.max(14, size);
}

const styles = StyleSheet.create({
  tile: { borderRadius: RADIUS.card, gap: SPACE.xs, flexGrow: 1, overflow: "hidden" },
  edge: { position: "absolute", height: CATEGORY_EDGE },
  press: { flexGrow: 1 },
});
