import { Pressable, StyleSheet, View } from "react-native";

import { Icon } from "../primitives/Icon";
import { SafariEnd } from "../primitives/SafariEnd";
import { ICON } from "../tokens/iconSize";

import { SYMBOL_DISC } from "./Row";

import { LINE_GAP, RADIUS, SPACE, TAP, TYPE, TYPE_COMPACT } from "../tokens/theme";

import { useTheme } from "../tokens/useTheme";

/**
 * A state ("geschätzt", "angemeldet") as a coloured word in the meta line, in the tone a pill would have; `ink` for a fact in
 * the text colour beside a coloured one (Mensa's "Schwein, Rind" beside "vegan"), so the two differ by brightness too.
 */
import type { DenseRowEnd } from "./DenseRow";

const SLOT_GAP = SPACE.m - SPACE.s;
const LEAD_META = TYPE.dense;

export function EndView({ end }: { end: DenseRowEnd }) {
  const { colors } = useTheme();
  switch (end.kind) {
    case "chevron":
      return <Icon name="chevron.right" size={ICON.chevron} color={colors.faint} weight="semibold" />;
    case "disclosure":
      return (
        <Icon
          name={end.open ? "chevron.up" : "chevron.down"}
          size={ICON.chevron}
          color={colors.faint}
          weight="semibold"
        />
      );
    case "safari":
      return <SafariEnd />;
    case "maps":
      return <Icon name="map" size={ICON.symbol} color={colors.faint} />;
    case "check":
    case "select": {
      const circle = (
        <Icon
          name={end.checked ? "checkmark.circle.fill" : "circle"}
          size={ICON.check}
          color={!end.checked ? colors.faint : end.kind === "check" ? colors.good : colors.accentText}
        />
      );
      if (!end.onToggle) {
        return (
          <View accessible accessibilityRole="image" accessibilityLabel={end.label} style={denseRowStyles.check}>
            {circle}
          </View>
        );
      }
      return (
        <Pressable
          onPress={end.onToggle}
          hitSlop={8}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: end.checked }}
          accessibilityLabel={end.label ?? "Auswählen"}
          style={denseRowStyles.check}
        >
          {circle}
        </Pressable>
      );
    }
  }
}

export const denseRowStyles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: SPACE.s, paddingVertical: SPACE.s, minHeight: 48 },
  large: { minHeight: 52 },
  lead: { paddingVertical: SPACE.m, minHeight: 76 },
  leadBlock: { paddingVertical: 7 },
  stackedBlock: { alignSelf: "flex-start", marginBottom: SPACE.xs },
  leadDate: { fontSize: 16, lineHeight: 20, fontWeight: "600" },
  // A lead row's title: the size of a section, in the rows' own face.
  leadTitle: { fontSize: TYPE.section, lineHeight: 25 },
  leadTitleCompact: { fontSize: TYPE_COMPACT.section, lineHeight: 23 },
  leadMeta: { fontSize: LEAD_META, lineHeight: 20 },
  edge: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3 },
  block: { paddingVertical: 3, borderRadius: RADIUS.control, alignItems: "center", marginRight: SLOT_GAP },
  // Over the block, not a border of it: the block keeps its size with and without the line.
  blockFrame: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderWidth: 1,
    borderRadius: RADIUS.control,
  },
  codeBlock: { minHeight: 30, paddingHorizontal: 3, justifyContent: "center" },
  symbolSlot: { alignItems: "center", marginRight: SLOT_GAP },
  disc: {
    width: SYMBOL_DISC,
    height: SYMBOL_DISC,
    borderRadius: RADIUS.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  // The capitals' size: a block's two short lines.
  blockText: { fontSize: TYPE.caps, lineHeight: 14 },
  body: { flex: 1, minWidth: 0, gap: LINE_GAP },
  seen: { fontWeight: "400" },
  titleLine: { flexDirection: "row", alignItems: "baseline", gap: SPACE.s },
  grow: { flex: 1 },
  state: { fontWeight: "600" },
  inlineMeta: { maxWidth: "45%", textAlign: "right" },
  check: { width: TAP, height: TAP, alignItems: "center", justifyContent: "center", marginRight: -SPACE.s },
});
