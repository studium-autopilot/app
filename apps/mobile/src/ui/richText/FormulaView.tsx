import type { Formula, FormulaNode } from "@studium-autopilot/core";
import { StyleSheet, Text, View } from "react-native";
import { RADIUS } from "../tokens/radius";
import { SPACE } from "../tokens/theme";
import {
  AXIS_SHIFT,
  FRACTION_GAP,
  FRACTION_SIDE,
  fractionStyle,
  GLYPH,
  heightOf,
  isBigOperator,
  LIMIT_GAP,
  lowerShift,
  nodeBox,
  operatorScale,
  ROOT,
  rowBox,
  rowBoxes,
  rule,
  scriptPlace,
  scriptStyle,
  spaceBetween,
  type FormulaStyle,
  upperShift,
} from "./formulaBox";
import { FormulaAccent } from "./FormulaAccent";
import { FORMULA_FONT } from "./formulaFont";
import { Bracket, RootSign } from "./FormulaMarks";

export interface FormulaColours {
  text: string;
  /** A cloze gap's answer stands on `mark`; its place while hidden is written in `hidden`. */
  mark: string;
  hidden: string;
}

interface Drawn {
  style: FormulaStyle;
  colours: FormulaColours;
}

/** A row of a formula: every part set on one baseline, `formulaBox.ts` giving each its height. */
export function FormulaRow({ items, small, ...drawn }: { items: Formula; small?: boolean } & Drawn) {
  const row = rowBox(items, drawn.style, small);
  const { size } = drawn.style;
  return (
    <View style={[styles.row, { height: heightOf(row) }]}>
      {items.map((node, i) => (
        <View
          key={i}
          style={{
            marginTop: row.up - nodeBox(node, drawn.style).up,
            marginLeft: spaceBetween(items[i - 1], node, small ?? false) * size,
          }}
        >
          <Node node={node} {...drawn} />
        </View>
      ))}
    </View>
  );
}

function Glyphs({
  text,
  node,
  style,
  colours,
}: { text: string; node: "italic" | "upright" | "bold" | "words" } & Drawn) {
  const { size } = style;
  return (
    <View style={{ height: (GLYPH.up + GLYPH.down) * size }}>
      <Text
        allowFontScaling={false}
        style={[
          styles.glyph,
          {
            fontFamily: FORMULA_FONT,
            fontSize: size,
            lineHeight: GLYPH.line * size,
            marginTop: (GLYPH.up - GLYPH.baseline) * size,
            color: colours.text,
            fontStyle: node === "italic" ? "italic" : "normal",
            fontWeight: node === "bold" ? "700" : "400",
          },
        ]}
      >
        {/* A word's own spaces at its ends count: "x  falls  y". */}
        {node === "words" ? text.replace(/ /g, "\u00a0") : text}
      </Text>
    </View>
  );
}

function Node({ node, style, colours }: { node: FormulaNode } & Drawn) {
  const { size } = style;
  const drawn = { style, colours };
  switch (node.kind) {
    case "symbol":
      return isBigOperator(node) ? (
        <Operator text={node.text} {...drawn} />
      ) : (
        <Glyphs text={node.text} node={node.face} {...drawn} />
      );
    case "words":
      return <Glyphs text={node.text} node="words" {...drawn} />;
    case "space":
      return <View style={{ width: node.width * size }} />;
    case "group":
      return <FormulaRow items={node.items} {...drawn} />;
    case "gap":
      return (
        <View style={node.hidden ? null : [styles.gap, { backgroundColor: colours.mark }]}>
          <FormulaRow
            items={node.items}
            style={style}
            colours={node.hidden ? { ...colours, text: colours.hidden } : colours}
          />
        </View>
      );
    case "fraction": {
      const inner = { style: fractionStyle(style), colours };
      return (
        <View style={[styles.centred, { marginHorizontal: FRACTION_SIDE * size }]}>
          <FormulaRow items={node.top} {...inner} />
          <View
            style={{
              alignSelf: "stretch",
              height: rule(size),
              marginVertical: FRACTION_GAP * size,
              backgroundColor: node.bar ? colours.text : undefined,
            }}
          />
          <FormulaRow items={node.bottom} {...inner} />
        </View>
      );
    }
    case "root":
      return <Root node={node} {...drawn} />;
    case "script":
      return <Script node={node} {...drawn} />;
    case "accent":
      return (
        <FormulaAccent node={node} style={style} colour={colours.text}>
          <FormulaRow items={node.body} {...drawn} />
        </FormulaAccent>
      );
    case "fence": {
      const box = nodeBox(node, style);
      const height = heightOf(box);
      return (
        <View style={styles.row}>
          <Bracket mark={node.open} height={height} size={size} color={colours.text} />
          <View style={{ marginTop: box.up - rowBox(node.body, style).up }}>
            <FormulaRow items={node.body} {...drawn} />
          </View>
          <Bracket mark={node.close} height={height} size={size} color={colours.text} />
        </View>
      );
    }
    case "table":
      return <Table node={node} {...drawn} />;
  }
}

function Operator({ text, style, colours }: { text: string } & Drawn) {
  const size = operatorScale(style) * style.size;
  return (
    <View style={[styles.operator, { height: size }]}>
      <Text
        allowFontScaling={false}
        style={{
          fontFamily: FORMULA_FONT,
          fontSize: size,
          lineHeight: GLYPH.line * size,
          color: colours.text,
          transform: [{ translateY: -AXIS_SHIFT * size }],
        }}
      >
        {text}
      </Text>
    </View>
  );
}

function Root({ node, style, colours }: { node: Extract<FormulaNode, { kind: "root" }> } & Drawn) {
  const { size } = style;
  const height = heightOf(nodeBox(node, style));
  const index = { style: { size: scriptStyle(style).size * 0.85, display: false }, colours };
  return (
    <View style={styles.row}>
      {node.index ? (
        <View
          style={{
            marginTop: Math.max(0, height - size * 0.62 - heightOf(rowBox(node.index, index.style))),
            marginRight: -size * 0.24,
          }}
        >
          <FormulaRow items={node.index} {...index} />
        </View>
      ) : null}
      <RootSign height={height} size={size} color={colours.text} />
      <View
        style={{
          borderTopWidth: rule(size),
          borderColor: colours.text,
          paddingTop: ROOT.over * size,
          paddingHorizontal: size * 0.06,
        }}
      >
        <FormulaRow items={node.body} style={style} colours={colours} />
      </View>
    </View>
  );
}

function Script({ node, style, colours }: { node: Extract<FormulaNode, { kind: "script" }> } & Drawn) {
  const { size } = style;
  const inner = { style: scriptStyle(style), colours, small: true };
  const above = node.above ? <FormulaRow items={node.above} {...inner} /> : null;
  const below = node.below ? <FormulaRow items={node.below} {...inner} /> : null;
  const base = <FormulaRow items={node.base} style={style} colours={colours} />;
  if (node.limits && style.display)
    return (
      <View style={[styles.centred, { gap: LIMIT_GAP * size }]}>
        {above}
        {base}
        {below}
      </View>
    );
  const baseBox = rowBox(node.base, style);
  const aboveBox = node.above ? rowBox(node.above, inner.style, true) : null;
  const belowBox = node.below ? rowBox(node.below, inner.style, true) : null;
  const { raise, drop } = scriptPlace(baseBox, aboveBox, belowBox, size);
  const up = nodeBox(node, style).up;
  const aboveTop = aboveBox ? up - raise - aboveBox.up : 0;
  const belowTop = belowBox ? up + drop - belowBox.up : 0;
  return (
    <View style={styles.row}>
      <View style={{ marginTop: up - baseBox.up }}>{base}</View>
      <View style={{ marginLeft: size * 0.05 }}>
        {above ? <View style={{ marginTop: aboveTop, marginLeft: upperShift(node.base, size) }}>{above}</View> : null}
        {below ? (
          <View
            style={{
              marginTop: belowTop - (aboveBox ? aboveTop + heightOf(aboveBox) : 0),
              marginLeft: lowerShift(node.base, size),
            }}
          >
            {below}
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Column by column, since a column's width is its widest cell's; every row's height is known beforehand. */
function Table({ node, style, colours }: { node: Extract<FormulaNode, { kind: "table" }> } & Drawn) {
  const { size } = style;
  const { boxes, gap } = rowBoxes(node.rows, style);
  const columns = Math.max(...node.rows.map((row) => row.length));
  const equation = node.align === "equation";
  return (
    <View style={[styles.row, { columnGap: equation ? 0.28 * size : size }]}>
      {Array.from({ length: columns }, (_, column) => (
        <View
          key={column}
          style={{
            rowGap: gap,
            alignItems: equation
              ? column % 2
                ? "flex-start"
                : "flex-end"
              : node.align === "left"
                ? "flex-start"
                : "center",
          }}
        >
          {node.rows.map((row, i) => {
            const cell = row[column] ?? [];
            const box = boxes[i] ?? rowBox(cell, style);
            return (
              <View key={i} style={{ height: heightOf(box), paddingTop: box.up - rowBox(cell, style).up }}>
                <FormulaRow items={cell} style={style} colours={colours} />
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start" },
  centred: { alignItems: "center" },
  operator: { justifyContent: "center" },
  gap: { borderRadius: RADIUS.cell, paddingHorizontal: SPACE.xs / 2 },
  glyph: { includeFontPadding: false },
});
