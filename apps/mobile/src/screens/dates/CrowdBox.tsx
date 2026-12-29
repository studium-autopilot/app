import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { RADIUS, textLine, Txt, useTheme } from "../../ui";
import type { TimedItem } from "./dayItems";
import { itemLabel, openItem } from "./openItem";
import { roomFor } from "./TimeBlock";
import { useItemColour } from "./useItemColour";

/** More at once than a week's column has lanes for (`columnPieces`): one box that names each with its room, a tap apiece. */
export function CrowdBox({
  items,
  top,
  height,
  width,
}: {
  items: readonly TimedItem[];
  top: number;
  height: number;
  width: number;
}) {
  const { colors } = useTheme();
  const { fontScale } = useWindowDimensions();
  const colourOf = useItemColour();
  const roomy = height / items.length >= 2 * textLine("small", fontScale);
  return (
    <View style={[styles.box, { top, height, width, backgroundColor: colors.card, borderColor: colors.borderStrong }]}>
      {items.map((item) => (
        <Pressable
          key={item.key}
          onPress={() => openItem(item)}
          accessibilityRole="button"
          accessibilityLabel={itemLabel(item)}
          style={[styles.item, { borderLeftColor: colourOf(item).line }]}
        >
          <Txt variant="label" numberOfLines={1} strike={item.struck}>
            {item.short}
          </Txt>
          {roomy ? (
            <Txt variant="small" tone="muted" numberOfLines={1}>
              {roomFor(item.room, 0, (text) => text.length < 8) ?? item.word}
            </Txt>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: "absolute",
    left: 2,
    borderRadius: RADIUS.day,
    borderWidth: 1,
    padding: 3,
    gap: 2,
    overflow: "hidden",
  },
  item: { flex: 1, minHeight: 0, borderLeftWidth: 3, paddingLeft: 4, justifyContent: "center", overflow: "hidden" },
});
