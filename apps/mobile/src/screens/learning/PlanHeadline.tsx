import { StyleSheet, useWindowDimensions, View } from "react-native";
import { keepParts } from "../../ui/format";
import { textScale, Txt } from "../../ui/Text";
import { TYPE } from "../../ui/theme";
import { useLineRoom } from "../../ui/useLineRoom";
import type { Standing } from "./planChartModel";

/**
 * A plan's state as its page's headline (Lernplan, a module's plan): "11 Kapitel überfällig" in the serif at the metric size,
 * in the text colour, and the way back under it at the body size. On the page, not in a card, so it heads what follows; the rows' words carry
 * the warning colour (an amber headline over amber rows left nothing standing out, Philip 12.11.: "No visual hierarchy").
 */
export function PlanHeadline({ state }: { state: Standing }) {
  const { fontScale } = useWindowDimensions();
  // The way back keeps no part whole that is wider than the headline ("nachholen bis So 22.11." at large text on a phone).
  const line = useLineRoom(state.lead ? [{ text: state.lead }] : [], TYPE.body * textScale("body", fontScale));
  return (
    <View style={styles.headline} accessibilityRole="header" onLayout={line.onLayout}>
      <Txt variant="metric">{state.headline}</Txt>
      {state.lead ? (
        <Txt tone="muted">
          {keepParts(state.lead, undefined, line.room())}
        </Txt>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  headline: { gap: 2, flexShrink: 1 },
});
