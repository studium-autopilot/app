import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { RADIUS, showActionSheet, textLine, time, Txt, useTheme } from "../../ui";
import type { TimedItem } from "./dayItems";
import { itemLabel, openItem } from "./openItem";
import { roomFor } from "./TimeBlock";
import { useItemColour } from "./useItemColour";
import { CROWD_GAP, CROWD_PAD, crowdHolds } from "./weekCrowds";

/**
 * More at once than a week's column has lanes for (`columnPieces`): one box that names each with its room, a tap apiece. Half an
 * hour is too low for three names; there it says how many, and a tap lists them.
 */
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
  const box = { top, height, width, backgroundColor: colors.card, borderColor: colors.borderStrong };
  if (!crowdHolds(items.length, height, textLine("label", fontScale))) {
    const said = `${items.length} zugleich`;
    const choose = () =>
      showActionSheet(
        {
          title: said,
          options: [
            ...items.map((item) =>
              [time(item.start), item.short, roomFor(item.room, 0, () => true)].filter(Boolean).join(" "),
            ),
            "Abbrechen",
          ],
          cancelButtonIndex: items.length,
        },
        (index) => {
          const item = items[index];
          if (item) openItem(item);
        },
      );
    return (
      <Pressable
        onPress={choose}
        accessibilityRole="button"
        accessibilityLabel={`${said}: ${items.map((item) => item.short).join(", ")}`}
        style={[styles.box, styles.closed, box]}
      >
        <Txt variant="label" numberOfLines={1}>
          {said}
        </Txt>
      </Pressable>
    );
  }
  return (
    <View style={[styles.box, box]}>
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
    padding: CROWD_PAD - 1,
    gap: CROWD_GAP,
    overflow: "hidden",
  },
  closed: { alignItems: "center", justifyContent: "center", paddingVertical: 0 },
  item: { flex: 1, minHeight: 0, borderLeftWidth: 3, paddingLeft: 4, justifyContent: "center", overflow: "hidden" },
});
