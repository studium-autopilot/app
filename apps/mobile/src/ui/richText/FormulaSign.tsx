import { Text, type StyleProp, type TextStyle } from "react-native";
import { GLYPH } from "./formulaBox";
import { FORMULA_FONT } from "./formulaFont";

/**
 * How far a sign may reach over its own box, in em. iOS draws a text only inside its box: a slanted f lost its hooks, which stand over
 * its width. Padding makes the box larger, an equal negative margin keeps every sign in its place.
 */
export const BLEED = 0.35;

/**
 * Letters or one sign in the formulas' font, on the line `GLYPH` describes, `marginTop` under its parent's top. The height is given:
 * in a parent lower than the line, as ∑'s is, the text would be measured no taller than that and lose its foot.
 */
export function FormulaSign({
  text,
  size,
  color,
  marginTop = 0,
  style,
}: {
  text: string;
  size: number;
  color: string;
  marginTop?: number;
  style?: StyleProp<TextStyle>;
}) {
  const bleed = BLEED * size;
  return (
    <Text
      allowFontScaling={false}
      style={[
        {
          includeFontPadding: false,
          fontFamily: FORMULA_FONT,
          fontSize: size,
          lineHeight: GLYPH.line * size,
          height: GLYPH.line * size + 2 * bleed,
          padding: bleed,
          marginTop: marginTop - bleed,
          marginBottom: -bleed,
          marginHorizontal: -bleed,
          color,
        },
        style,
      ]}
    >
      {text}
    </Text>
  );
}
