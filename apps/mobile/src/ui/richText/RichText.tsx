import { plainLines, type RichLine, type RichPart } from "@studium-autopilot/core";
import { useMemo, type ReactNode } from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { Txt, textMiddle, textSize, type TextVariant } from "../primitives/Text";
import { typeset } from "../text/typeset";
import { SPACE } from "../tokens/theme";
import type { TextTone } from "../tokens/tone";
import { REGULAR_WIDTH } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";
import { centredOn, rowBox, spaceBefore, type FormulaStyle } from "./formulaBox";
import { lettersWider } from "./formulaFont";
import { FormulaRow, type FormulaColours } from "./FormulaView";
import { breakable, richUnits, type RichUnit, type UnitPart } from "./richUnits";
import { ShrinkToFit } from "./ShrinkToFit";

/** What a formula's line may take of the window before it is made to fit: the page's margins and the card's padding off. */
const SIDES = 96;
const WIDEST = 620;

/**
 * Card text with its formulas and emphasis (`parseRichText`, `parseClozeText`). A line without a formula is one `Txt`, as before;
 * one with formulas is a row of words and formulas that wraps. A formula alone on its line is set as on a line of its own, `$$` or
 * not.
 */
export function RichText({
  lines,
  variant = "body",
  tone = "text",
  center,
  selectable,
}: {
  lines: readonly RichLine[];
  variant?: TextVariant;
  tone?: TextTone;
  center?: boolean;
  selectable?: boolean;
}) {
  const theme = useTheme();
  const { colors } = theme;
  const { width, fontScale } = useWindowDimensions();
  const size = textSize(variant, fontScale, width < REGULAR_WIDTH);
  const mark = theme.tint(colors.accentText, "soft", colors.card);
  const colours: FormulaColours = { text: colors[tone], mark, hidden: colors.accentText };
  const room = Math.min(width - SIDES, WIDEST);
  const blocks = useMemo(() => blocksOf(lines), [lines]);
  return (
    <View style={styles.stack}>
      {blocks.map((block, i) => {
        if (block.kind === "text")
          return (
            <Txt key={i} variant={variant} tone={tone} center={center} selectable={selectable}>
              {runs(block.parts, variant, tone, mark)}
            </Txt>
          );
        // The serif letters look smaller than the text's at the same size.
        const style: FormulaStyle = { size: size * 1.08, display: block.kind === "display" };
        const said = plainLines([block.line]);
        return (
          <View
            key={i}
            accessible
            accessibilityRole="text"
            accessibilityLabel={said}
            style={[styles.line, center ? styles.centre : null]}
          >
            {block.units.map((unit, j) => (
              <Unit
                key={j}
                unit={unit}
                {...{ said, center, variant, tone, style, colours, mark, size, room, selectable }}
              />
            ))}
          </View>
        );
      })}
    </View>
  );
}

type Block = { kind: "text"; parts: RichPart[] } | { kind: "mixed" | "display"; line: RichLine; units: RichUnit[] };

/** Lines without a formula join into one text, so it wraps and is selected as one. */
function blocksOf(lines: readonly RichLine[]): Block[] {
  const blocks: Block[] = [];
  for (const line of lines) {
    const only =
      line.kind === "display"
        ? line
        : line.parts.length === 1 && line.parts[0]?.kind === "formula"
          ? line.parts[0]
          : null;
    if (only) {
      const units = breakable(only.formula).map((formula): RichUnit => ({
        parts: [{ kind: "formula", formula, gap: only.gap, whole: only.formula }],
        space: false,
      }));
      blocks.push({ kind: "display", line, units });
    } else if (line.kind === "line" && line.parts.some((part) => part.kind === "formula")) {
      blocks.push({ kind: "mixed", line, units: richUnits(line.parts) });
    } else if (line.kind === "line") {
      const last = blocks[blocks.length - 1];
      if (last?.kind === "text") last.parts.push(newLine, ...line.parts);
      else blocks.push({ kind: "text", parts: [...line.parts] });
    }
  }
  return blocks;
}
const newLine: RichPart = { kind: "text", text: "\n", bold: false, italic: false, code: false, gap: null };

function run(part: RichPart, key: number, variant: TextVariant, tone: TextTone, mark: string): ReactNode {
  if (part.kind === "formula") return null;
  if (!part.bold && !part.italic && !part.code && !part.gap) return typeset(part.text);
  return (
    <Txt
      key={key}
      variant={variant}
      tone={part.gap === "hidden" ? "accentText" : tone}
      weight={part.bold || part.gap ? "semibold" : undefined}
      style={[
        part.italic ? styles.italic : null,
        part.code ? styles.code : null,
        part.gap === "answer" ? { backgroundColor: mark } : null,
      ]}
    >
      {part.text}
    </Txt>
  );
}

/** Plain runs are one string, which `Txt` hyphenates; between others each is set here. */
function runs(parts: readonly RichPart[], variant: TextVariant, tone: TextTone, mark: string): ReactNode {
  const plain = parts.every((part) => part.kind === "text" && !part.bold && !part.italic && !part.code && !part.gap);
  if (plain) return parts.map((part) => (part.kind === "text" ? part.text : "")).join("");
  return parts.map((part, i) => run(part, i, variant, tone, mark));
}

function Unit({
  unit,
  said,
  center,
  variant,
  tone,
  style,
  colours,
  mark,
  size,
  room,
  selectable,
}: {
  unit: RichUnit;
  /** The line it is on, in words. */
  said: string;
  center: boolean | undefined;
  variant: TextVariant;
  tone: TextTone;
  style: FormulaStyle;
  colours: FormulaColours;
  mark: string;
  size: number;
  room: number;
  selectable: boolean | undefined;
}) {
  // Nothing breaks inside a unit, so all of it has to fit, text and formulas together.
  const wide = unit.parts.some((part) => part.kind === "formula") && unitWidth(unit, size, style) > room;
  const row = (formulas: FormulaStyle) => (
    <View
      style={[
        styles.unit,
        wide ? null : styles.within,
        unit.space ? { marginRight: size * (unit.parts.at(-1)?.kind === "formula" ? 0.3 : 0.25) } : null,
      ]}
    >
      {unit.parts.map((part, i) =>
        part.kind === "text" ? (
          <Txt key={i} variant={variant} tone={tone} selectable={selectable}>
            {runs([part], variant, tone, mark)}
          </Txt>
        ) : (
          <View
            key={i}
            style={[
              centredOn(
                textMiddle(variant) * size,
                rowBox(part.formula, formulas),
                part.gap === "answer" ? rowBox(part.whole, formulas) : undefined,
              ),
              part.gap === "answer" ? { backgroundColor: colours.mark } : null,
              style.display ? null : { marginLeft: spaceBefore(part.formula) * size },
            ]}
          >
            <FormulaRow items={part.formula} style={formulas} colours={colours} />
          </View>
        ),
      )}
    </View>
  );
  if (!wide) return row(style);
  return (
    <ShrinkToFit key={`${style.size} ${said}`} center={center}>
      {(share) => row({ ...style, size: style.size * share })}
    </ShrinkToFit>
  );
}

/** An estimate, as the formulas' own widths are. */
const partWidth = (part: UnitPart, size: number, style: FormulaStyle) =>
  part.kind === "text" ? part.text.length * size * 0.5 : rowBox(part.formula, style).width * lettersWider();
const unitWidth = (unit: RichUnit, size: number, style: FormulaStyle) =>
  unit.parts.reduce((sum, part) => sum + partWidth(part, size, style), 0);

const styles = StyleSheet.create({
  stack: { gap: SPACE.xs },
  line: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", rowGap: SPACE.xs },
  centre: { justifyContent: "center" },
  unit: { flexDirection: "row", alignItems: "center" },
  within: { maxWidth: "100%" },
  italic: { fontStyle: "italic" },
  code: {
    fontFamily: Platform.select({ ios: "Menlo", android: "monospace", default: "ui-monospace, Consolas, monospace" }),
  },
});
