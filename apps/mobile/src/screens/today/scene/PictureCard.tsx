import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { PRESSED_OPACITY, RADIUS, SPACE, Txt, useLayout, useTheme } from "../../../ui";

/** Up to this text size the words fit into the sky; larger ones stand under the picture. */
const SKY_TEXT = 1.15;
/** Narrower or lower, an iPad's large number would run into what stands at the right or under it. */
const NARROW = 220;
const LOW = 130;

export interface Size {
  width: number;
  height: number;
}

export interface PictureCardProps {
  /** The card's width in its first frame and the picture's height at least; then it is measured and fills its row. */
  first: Size;
  /** The number, or its state in words, set smaller. */
  title: string;
  inWords?: boolean;
  /** The lines under it, each with a mark before it where the picture has something to explain. */
  lines: readonly { text: string; mark?: (ink: string) => ReactNode }[];
  /** The words' ink on the picture's sky. */
  ink: string;
  /** What a screen reader says where the words alone wouldn't. */
  label?: string;
  picture: (size: Size) => ReactNode;
  onPress: () => void;
}

/** One of Heute's small cards that is a picture: its number and two lines in the sky at the top left, the scene under them. */
export function PictureCard({ first, title, inWords, lines, ink, label, picture, onPress }: PictureCardProps) {
  const { colors } = useTheme();
  const { regular, pad } = useLayout();
  const { fontScale } = useWindowDimensions();
  const [size, setSize] = useState(first);
  const inSky = fontScale <= SKY_TEXT;
  const colour = inSky ? ink : colors.text;
  const variant = inWords ? "section" : regular && (size.width < NARROW || size.height < LOW) ? "area" : "metric";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.frame, opacity: pressed ? PRESSED_OPACITY : 1 },
      ]}
    >
      <View
        style={[styles.picture, { minHeight: first.height }]}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          const next = { width: Math.round(width), height: Math.round(height) };
          setSize((last) => (last.width === next.width && last.height === next.height ? last : next));
        }}
      >
        {/* Out of the flow, or the picture would hold the card at the height it was first drawn in. */}
        <View style={styles.scene}>{picture(size)}</View>
      </View>
      <View style={inSky ? [styles.inSky, { left: pad }] : { padding: pad }}>
        <Txt variant={variant} tabular style={{ color: colour }}>
          {title}
        </Txt>
        {lines.map(({ text, mark }) => (
          <View key={text} style={styles.line}>
            {mark?.(colour)}
            <Txt variant="meta" weight="medium" style={[styles.text, { color: colour }]}>
              {text}
            </Txt>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, minWidth: 0, borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth, overflow: "hidden" },
  picture: { flexGrow: 1 },
  scene: { position: "absolute", left: 0, top: 0 },
  inSky: { position: "absolute", top: SPACE.s, pointerEvents: "none" },
  line: { flexDirection: "row", alignItems: "center", gap: SPACE.xs },
  text: { flexShrink: 1 },
});
