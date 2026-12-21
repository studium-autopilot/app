import { useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { breakJoints } from "../text/format";
import { Icon } from "../primitives/Icon";
import { ICON } from "../tokens/iconSize";
import { textScale, Txt } from "../primitives/Text";
import { stateBeside } from "../text/textRoom";
import { LINE_GAP, SPACE, TAP, TYPE } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useLineRoom } from "../text/useLineRoom";
import { useTheme } from "../tokens/useTheme";

export interface CompactRowProps {
  title: string;
  /** What the thing does (~40 characters), or the problem instead. */
  detail?: string;
  /** The state as one word. */
  state?: string;
  onPress?: () => void;
  chevron?: boolean;
}

/**
 * Settings and connections: 44 pt, title, the state as one word and a chevron; the whole row opens the detail. The title is never
 * cut: it wraps, a long name at its "/" too (`breakJoints`: "@react-native-async-storage/async-storage" in Lizenzen), and where
 * the title and the state don't fit on one line (`stateBeside`) the state moves under it, as in `SettingRow` and iOS Settings.
 */
export function CompactRow({ title, detail, state, onPress, chevron = true }: CompactRowProps) {
  const { colors } = useTheme();
  const { largeText, pad, width, margin } = useLayout();
  const { fontScale } = useWindowDimensions();
  // The row's text column, measured; until then a card across the page.
  const [column, setColumn] = useState(width - 2 * margin - 2 * pad);
  const titleRoom = useLineRoom(
    [{ text: title, face: "semibold" }],
    TYPE.body * textScale("rowTitle", fontScale),
    breakJoints,
  );
  const ends = onPress && chevron ? ICON.chevron + SPACE.s : 0;
  const under = Boolean(state) && (largeText || !stateBeside(title, state ?? "", column - ends, fontScale));
  const stateView = state ? (
    <Txt variant="body" tone="muted" style={under ? null : styles.state}>
      {state}
    </Txt>
  ) : null;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      onLayout={(e) => setColumn(e.nativeEvent.layout.width - 2 * pad)}
      style={({ pressed }) => [
        styles.row,
        { paddingHorizontal: pad },
        pressed ? { backgroundColor: colors.surface2 } : null,
      ]}
    >
      <View style={styles.body} onLayout={titleRoom.onLayout}>
        {/* A name, not a German word: no soft hyphens, it breaks at its own joints ("-", "/"). */}
        <Txt variant="rowTitle" hyphens={false}>
          {breakJoints(title, titleRoom.room("semibold"))}
        </Txt>
        {under ? stateView : null}
        {detail ? (
          <Txt variant="meta" tone="muted">
            {detail}
          </Txt>
        ) : null}
      </View>
      {under ? null : stateView}
      {onPress && chevron ? (
        <Icon name="chevron.right" size={ICON.chevron} color={colors.faint} weight="semibold" />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.s, minHeight: TAP, paddingVertical: SPACE.s },
  body: { flex: 1, gap: LINE_GAP },
  state: { flexShrink: 0, maxWidth: "60%", textAlign: "right" },
});
