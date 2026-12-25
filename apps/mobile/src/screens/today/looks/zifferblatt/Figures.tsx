import { StyleSheet, useWindowDimensions, View } from "react-native";
import { count, SPACE, TAP, textScale, textWidth, Txt, useTheme } from "../../../../ui";
import { hours } from "../blocks";
import type { Day } from "../dayTypes";
import { Press } from "../parts";
import { Serif } from "../Serif";

interface Figure {
  key: string;
  value: string;
  word: string;
  colour: string;
  label: string;
  open: () => void;
}

/** The counts of the day, in one row: what is new in ILIAS and what there is to learn. A count of nothing isn't there. */
export function Figures({ day, room }: { day: Day; room: number }) {
  const { colors } = useTheme();
  const scale = textScale("small", useWindowDimensions().fontScale);
  const { documents, cards, learn } = day;
  const figures: Figure[] = [];
  if (documents)
    figures.push({
      key: "documents",
      value: String(documents.count),
      word: "neu in ILIAS",
      colour: colors.info,
      label: count(documents.count, "neue Unterlage in ILIAS", "neue Unterlagen in ILIAS"),
      open: documents.open,
    });
  if (cards.count)
    figures.push({
      key: "cards",
      value: String(cards.count),
      word: cards.count === 1 ? "Karte fällig" : "Karten fällig",
      colour: colors.accentText,
      label: count(cards.count, "Karte fällig", "Karten fällig"),
      open: cards.open,
    });
  if (learn && learn.open + learn.spent > 0)
    figures.push({
      key: "learn",
      // With nothing left of today's plan, what of it is done.
      value: hours(learn.open || learn.spent),
      word: learn.open ? "Std. lernen" : "Std. abgehakt",
      colour: colors.accentText,
      label: `Lernen heute: ${learn.value}${learn.sub ? `, ${learn.sub}` : ""}`,
      open: learn.go,
    });
  if (!figures.length) return null;
  // Columns of one width, so that the figures stand in one order whatever their words are.
  const third = (room - 2 * SPACE.m) / 3;
  const longest = Math.max(...figures.map(({ word }) => textWidth(word))) * scale;
  const width = figures.length > 2 && longest <= third ? third : (room - SPACE.m) / 2;
  return (
    <View style={styles.row}>
      {figures.map((figure) => (
        <Press key={figure.key} onPress={figure.open} label={figure.label} style={[styles.figure, { width }]}>
          <Serif size={24} colour={figure.colour} leading={1.1} wraps>
            {figure.value}
          </Serif>
          <Txt variant="small" tone="muted" hyphens={false}>
            {figure.word}
          </Txt>
        </Press>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", columnGap: SPACE.m, rowGap: SPACE.s },
  figure: { minHeight: TAP },
});
