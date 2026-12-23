import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { RADIUS, SPACE, useTheme } from "../../ui";

/**
 * The one next thing of a page in a card of its own ("Als Nächstes" on a module's page and on Heute; review 13.11.: three equal
 * rows left it to reading): lead rows (`DenseRow lead`) with a 4 pt edge in the thing's colour; `urgent` (a deadline or an exam
 * within a week) tinted in it and framed, as Heute's tile for the next deadline is, its date block then on the card's fill. Dark
 * tints a deadline in a lifted slate (`WARN_FILL`), so it takes a stronger step there: at the soft one it stood 1.2 : 1 from the
 * cards under it, at the chip's with a heavier frame it outshone the header (reviews 13.11.).
 */
export function NextCard({ colour, urgent, children }: { colour: string; urgent: boolean; children: ReactNode }) {
  const theme = useTheme();
  const { colors } = theme;
  const fill = theme.tint(colour, theme.scheme === "dark" ? "outlined" : "soft", colors.card);
  return (
    <View
      style={[
        styles.card,
        urgent
          ? { backgroundColor: fill, borderColor: colour, borderWidth: 1 }
          : { backgroundColor: colors.card, borderColor: colors.frame, borderWidth: StyleSheet.hairlineWidth },
      ]}
    >
      {children}
      <View style={[styles.edge, { backgroundColor: urgent ? colour : theme.edgeColour(colour) }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: RADIUS.card, overflow: "hidden", marginBottom: SPACE.xs },
  edge: { position: "absolute", left: 0, top: 0, bottom: 0, width: 4 },
});
