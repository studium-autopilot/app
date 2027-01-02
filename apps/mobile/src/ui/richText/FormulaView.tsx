import type { Formula, FormulaNode } from "@studium-autopilot/core";
import { StyleSheet, View } from "react-native";
import { RADIUS } from "../tokens/radius";
import { SPACE } from "../tokens/theme";
import {
  AXIS_SHIFT,
  columnGap,
  indexStyle,
  rootPlace,
  FRACTION_GAP,
  FRACTION_SIDE,
  fractionStyle,
  GLYPH,
  heightOf,
  isBigOperator,
  LIMIT_GAP,
  nodeBox,
  operatorScale,
  ROOT,
  rowBox,
  rule,
  scriptPlace,
  scriptStyle,
  spaceBetween,
  tablePlace,
  type FormulaStyle,
  upperShift,
} from "./formulaBox";
import { FormulaAccent } from "./FormulaAccent";
import { INTEGRAL } from "./formulaFont";
import { Bracket, RootSign } from "./FormulaMarks";
import { FormulaSign } from "./FormulaSign";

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
      <FormulaSign
        // A word's own spaces at its ends count: "x  falls  y".
        text={node === "words" ? text.replace(/ /g, "\u00a0") : text}
        size={size}
        color={colours.text}
        marginTop={(GLYPH.up - GLYPH.baseline) * size}
        style={{ fontStyle: node === "italic" ? "italic" : "normal", fontWeight: node === "bold" ? "700" : "400" }}
      />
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
      // A bracket bends in towards a table's corners, where letters stand; round a row its ends are clear of them.
      const inside = node.body.some((part) => part.kind === "table") ? 0.14 * size : 0;
      return (
        <View style={styles.row}>
          <Bracket mark={node.open} height={height} size={size} color={colours.text} />
          <View style={{ marginTop: box.up - rowBox(node.body, style).up, marginHorizontal: inside }}>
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
    <View style={{ height: size }}>
      <FormulaSign
        text={text}
        size={size}
        color={colours.text}
        marginTop={((1 - GLYPH.line) / 2 - AXIS_SHIFT + (isIntegral(text) ? INTEGRAL.drop : 0)) * size}
      />
    </View>
  );
}

function Root({ node, style, colours }: { node: Extract<FormulaNode, { kind: "root" }> } & Drawn) {
  const { size } = style;
  const { height, rootTop, indexTop } = rootPlace(node, style);
  return (
    <View style={styles.row}>
      {node.index ? (
        <View style={{ marginTop: indexTop, marginRight: -size * 0.24 }}>
          <FormulaRow items={node.index} style={indexStyle(style)} colours={colours} />
        </View>
      ) : null}
      <View style={{ marginTop: rootTop }}>
        <RootSign height={height} size={size} color={colours.text} />
      </View>
      <View
        style={{
          marginTop: rootTop,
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

const isIntegral = (text: string) => /[∫∬∭∮]/.test(text);

/** An integral slants: its lower bound moves in under it. */
const lowerShift = (base: Formula, size: number) =>
  base[0]?.kind === "symbol" && isIntegral(base[0].text) ? -INTEGRAL.slant * size : 0;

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
  const { heights, gap } = tablePlace(node, style);
  const columns = Math.max(...node.rows.map((row) => row.length));
  const equation = node.align === "equation";
  return (
    <View style={[styles.row, { columnGap: columnGap(node.align) * size }]}>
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
            const box = heights[i] ?? rowBox(cell, style);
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
  gap: { borderRadius: RADIUS.cell, paddingHorizontal: SPACE.xs / 2 },
});
