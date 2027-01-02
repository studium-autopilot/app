import type { ReactNode } from "react";
import { Platform, Text, useWindowDimensions, type StyleProp, type TextStyle } from "react-native";
import { selectionColours } from "../tokens/selectionColours";
import { DISPLAY_FONT, TYPE, TYPE_COMPACT, displayLineHeight } from "../tokens/theme";
import type { TextTone } from "../tokens/tone";

export type { TextTone };
import { typeset } from "../text/typeset";
import { REGULAR_WIDTH } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";

export type TextVariant =
  | "body"
  | "rowTitle"
  | "title500"
  | "denseTitle"
  | "meta"
  | "small"
  | "label"
  | "caps"
  | "mini"
  | "section"
  | "area"
  | "metric"
  | "display"
  | "title"
  | "hero"
  | "poster";
export type TextWeight = "regular" | "medium" | "semibold";

const WEIGHTS: Readonly<Record<TextWeight, TextStyle["fontWeight"]>> = {
  regular: "400",
  medium: "500",
  semibold: "600",
};

const display = (fontSize: number): TextStyle => ({
  fontSize,
  fontFamily: DISPLAY_FONT,
  fontWeight: "500",
  lineHeight: displayLineHeight(fontSize),
});

/** A poster's words: the system face, heavy and tight. */
const poster = (fontSize: number): TextStyle => ({
  fontSize,
  fontWeight: "800",
  letterSpacing: -0.03 * fontSize,
  lineHeight: Math.round(fontSize * 1.06),
});

/**
 * Each variant names its weight, the regular ones too: a nested run takes its own variant's weight, not the bold of the text
 * around it (" 6 ECTS" after a semester's label).
 */
const VARIANTS: Readonly<Record<TextVariant, TextStyle>> = {
  body: { fontSize: TYPE.body, fontWeight: "400", lineHeight: 22 },
  rowTitle: { fontSize: TYPE.body, fontWeight: "600", lineHeight: 22 },
  title500: { fontSize: TYPE.body, fontWeight: "500", lineHeight: 22 },
  denseTitle: { fontSize: TYPE.dense, fontWeight: "600", lineHeight: 19 },
  meta: { fontSize: TYPE.meta, fontWeight: "400", lineHeight: 18 },
  small: { fontSize: TYPE.small, fontWeight: "400", lineHeight: 16 },
  label: { fontSize: TYPE.small, fontWeight: "600", lineHeight: 16 },
  caps: { fontSize: TYPE.caps, fontWeight: "600", lineHeight: 14, letterSpacing: 0.7, textTransform: "uppercase" },
  mini: { fontSize: TYPE.mini, fontWeight: "600", lineHeight: 13 },
  section: display(TYPE.section),
  area: display(TYPE.area),
  metric: display(TYPE.metric),
  display: display(TYPE.display),
  /** A page's title in its head: `display` on an iPad, smaller on a phone. */
  title: display(TYPE.display),
  /** The welcome's word mark, the one place larger than a page's title. */
  hero: display(TYPE.hero),
  poster: poster(TYPE.poster),
};

/** The serif sizes on a phone (`TYPE_COMPACT`). */
const COMPACT: Readonly<Partial<Record<TextVariant, TextStyle>>> = {
  section: display(TYPE_COMPACT.section),
  area: display(TYPE_COMPACT.area),
  metric: display(TYPE_COMPACT.metric),
  display: display(TYPE_COMPACT.display),
  title: display(TYPE_COMPACT.title),
  hero: display(TYPE_COMPACT.hero),
  poster: poster(TYPE_COMPACT.poster),
};

/**
 * Growth with Dynamic Type. Capitals are wider than the words they spell, so labels stop at 1.4× ("NÄCHSTE PRÜFUNG" in a phone's
 * half tile); the serif sizes start large and stop at 1.5×, so a metric stays on one line at the larger text sizes.
 */
const MAX_SCALE: Readonly<Partial<Record<TextVariant, number>>> = {
  small: 1.6,
  label: 1.6,
  caps: 1.4,
  mini: 1.4,
  section: 1.5,
  area: 1.5,
  metric: 1.5,
  display: 1.5,
  title: 1.5,
  hero: 1.3,
  poster: 1.2,
};

/** How much a `variant` grows at the window's `fontScale`: what `Txt` draws it at, for a box sized to its text. */
export function textScale(variant: TextVariant, fontScale: number): number {
  return Math.min(fontScale, MAX_SCALE[variant] ?? 2);
}

/** The letters of a `variant` in points as `Txt` draws them, for what is drawn beside text at its size (`richText/`). */
export function textSize(variant: TextVariant, fontScale: number, compact: boolean): number {
  const style = (compact && COMPACT[variant]) || VARIANTS[variant];
  return (style.fontSize ?? TYPE.body) * textScale(variant, fontScale);
}

/**
 * The middle of a `variant`'s line over its baseline, in em: what stands beside text, centred on its line, meets the words' baseline
 * by it. The serif's long descenders push its letters up in their line.
 */
export const textMiddle = (variant: TextVariant) => (VARIANTS[variant].fontFamily === DISPLAY_FONT ? 0.22 : 0.35);

/** The line a `variant` takes at the window's `fontScale` (React Native grows the line height with the text); not a phone's serif sizes. */
export function textLine(variant: TextVariant, fontScale: number): number {
  return (VARIANTS[variant].lineHeight ?? 0) * textScale(variant, fontScale);
}

/**
 * The `lineHeight` with which a line of `variant` takes at most `line` points times `textScale`, for a box that counts its lines.
 * iOS and the web stop the line's growth with the font's; Android stops only the font's, and a box's last line was cut in half.
 */
export function cappedLine(variant: TextVariant, line: number, fontScale: number): number {
  return Platform.OS === "android" ? (line * textScale(variant, fontScale)) / fontScale : line;
}

export interface TxtProps {
  children: ReactNode;
  variant?: TextVariant;
  tone?: TextTone;
  weight?: TextWeight;
  numberOfLines?: number;
  tabular?: boolean;
  strike?: boolean;
  underline?: boolean;
  center?: boolean;
  style?: StyleProp<TextStyle>;
  selectable?: boolean;
  /** One line that shrinks instead of being cut (segment labels): `true` down to 80 %, a number down to that share. On web too (`web-shims/react-native/fitText.js`). */
  fit?: boolean | number;
  /** `false`: no soft hyphens, lines break only between words; for a box sized so its longest word fits (Kontakte's tiles). */
  hyphens?: boolean;
}

/** All text of the app: one of the type sizes (`TYPE`, shape, spacing), one colour token, Dynamic Type on, set with `typeset` (hyphens, codes kept with their word). */
export function Txt({
  children,
  variant = "body",
  tone = "text",
  weight,
  numberOfLines,
  tabular,
  strike,
  underline,
  center,
  style,
  selectable,
  fit,
  hyphens = true,
}: TxtProps) {
  const { colors } = useTheme();
  const compact = useWindowDimensions().width < REGULAR_WIDTH;
  const decoration: TextStyle["textDecorationLine"] =
    strike && underline ? "underline line-through" : strike ? "line-through" : underline ? "underline" : "none";
  return (
    <Text
      numberOfLines={fit ? 1 : numberOfLines}
      adjustsFontSizeToFit={Boolean(fit)}
      minimumFontScale={fit ? (fit === true ? 0.8 : fit) : undefined}
      selectable={selectable}
      // Android draws a selection in this colour, opaque, under the text (`selectionColours`); iOS takes no colour on a Text.
      selectionColor={
        selectable && Platform.OS === "android" ? selectionColours(colors, Platform.OS).selectionColor : undefined
      }
      maxFontSizeMultiplier={MAX_SCALE[variant] ?? 2}
      style={[
        (compact && COMPACT[variant]) || VARIANTS[variant],
        { color: colors[tone], textDecorationLine: decoration },
        weight ? { fontWeight: WEIGHTS[weight] } : null,
        tabular ? { fontVariant: ["tabular-nums"] } : null,
        center ? { textAlign: "center" } : null,
        style,
      ]}
    >
      {typeof children === "string" && !fit && hyphens ? typeset(children) : children}
    </Text>
  );
}
