import type { FormulaNode } from "@studium-autopilot/core";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { GLYPH, isShort, nodeBox, rowBox, rule, type FormulaStyle } from "./formulaBox";
import { FORMULA_FONT } from "./formulaFont";

const ACCENTS = { hat: "ˆ", tilde: "˜", dot: "˙", ddot: "¨" } as const;

/** The mark over (or the line under) its body, which comes set as `children`. */
export function FormulaAccent({
  node,
  style,
  colour,
  children,
}: {
  node: Extract<FormulaNode, { kind: "accent" }>;
  style: FormulaStyle;
  colour: string;
  children: ReactNode;
}) {
  const { size } = style;
  const thin = rule(size);
  if (node.mark === "underline")
    return <View style={{ borderBottomWidth: thin, borderColor: colour, paddingBottom: 0.06 * size }}>{children}</View>;
  const short = isShort(node.body);
  const lift = nodeBox(node, style).up - rowBox(node.body, style).up;
  // Where the accent's foot stands over the baseline: close over a letter without a stem.
  const foot = short ? 0.58 * size : nodeBox(node, style).up - 0.12 * size;
  const top = nodeBox(node, style).up - foot;
  return (
    <View style={{ paddingTop: lift }}>
      {node.mark === "bar" ? (
        <View style={[styles.over, { top: top - thin, height: thin, backgroundColor: colour }]} />
      ) : node.mark === "vec" ? (
        <View style={[styles.over, styles.centred, { top: top - 0.42 * size }]}>
          <Text
            allowFontScaling={false}
            style={[styles.glyph, { fontSize: size * 0.62, lineHeight: size * 0.62, color: colour }]}
          >
            →
          </Text>
        </View>
      ) : (
        // These marks stand about half an em over their own baseline.
        <View style={[styles.over, styles.centred, { top: top + 0.54 * size - GLYPH.baseline * size }]}>
          <Text
            allowFontScaling={false}
            style={{ fontFamily: FORMULA_FONT, fontSize: size, lineHeight: GLYPH.line * size, color: colour }}
          >
            {ACCENTS[node.mark]}
          </Text>
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  centred: { alignItems: "center" },
  over: { position: "absolute", left: 0, right: 0 },
  glyph: { includeFontPadding: false },
});
