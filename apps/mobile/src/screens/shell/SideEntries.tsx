import { useRef, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { Icon, ICON, SPACE, useTheme, withAlpha } from "../../ui";

/** Less than this under the edge is the last entry's own padding. */
const ENOUGH = 8;

/** A sidebar's entries between its head and foot. In a low window they scroll, and a shade with an arrow says that more follow. */
export function SideEntries({ gap, children }: { gap: number; children: ReactNode }) {
  const { colors } = useTheme();
  const at = useRef({ view: 0, content: 0, y: 0 });
  const [more, setMore] = useState(false);
  const read = (next: Partial<typeof at.current>) => {
    Object.assign(at.current, next);
    const { view, content, y } = at.current;
    setMore(view > 0 && content - view - y > ENOUGH);
  };
  return (
    <View style={styles.fill}>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={{ gap }}
        contentInsetAdjustmentBehavior="never"
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={false}
        scrollEventThrottle={32}
        onLayout={(event) => read({ view: event.nativeEvent.layout.height })}
        onContentSizeChange={(_, content) => read({ content })}
        onScroll={(event) => read({ y: event.nativeEvent.contentOffset.y })}
      >
        {children}
      </ScrollView>
      {more ? (
        <View
          pointerEvents="none"
          style={[
            styles.more,
            {
              backgroundImage: `linear-gradient(to bottom, ${withAlpha(colors.surface2, 0)}, ${colors.surface2} 70%)`,
            },
          ]}
        >
          <Icon name="chevron.down" size={ICON.chevron} color={colors.muted} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  more: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 2 * SPACE.l,
    alignItems: "center",
    justifyContent: "flex-end",
  },
});
