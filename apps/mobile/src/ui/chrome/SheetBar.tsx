import { Fragment, useState } from "react";
import { Pressable, StyleSheet, useWindowDimensions, View } from "react-native";
import { textScale, Txt } from "../primitives/Text";
import { textWidth } from "../text/textWidth";
import { DISABLED_OPACITY, SPACE, TYPE } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";
import { sheetBarLayout, sheetBarParts, TITLE_LINES, titleWords, type SheetBarLayout } from "./sheetBarLayout";

export interface SheetAction {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}

/**
 * The bar on top of a sheet, laid out as iOS does: a plain close ("Fertig") sits on the right; a form cancels on the left
 * ("Abbrechen") and keeps its one main action on the right ("Hinzufügen"), visible without scrolling. The bar runs edge to edge;
 * its buttons stay inside the safe area (an iPhone in landscape). Where the title's words don't fit between them in two lines
 * (large text sizes on a phone: "Karte bearbeiten" beside "Abbrechen", "Quellen und Interessen" beside "Fertig"), the title takes
 * lines of its own under them, as many as it needs; where the two buttons don't fit side by side ("Abbrechen" and "Hinzufügen"
 * at twice the size on a phone up to 390 pt; a 393 pt phone keeps them in the row), the action takes a line of its own under the
 * cancel, at the right as before (`sheetBarLayout`).
 */
export function SheetBar({
  title,
  closeLabel,
  onClose,
  action,
}: {
  title: string;
  closeLabel: string;
  onClose: () => void;
  action?: SheetAction;
}) {
  const { colors } = useTheme();
  const { side } = useLayout();
  const { fontScale } = useWindowDimensions();
  const [layout, setLayout] = useState<SheetBarLayout>("row");
  const cancels = action !== undefined || closeLabel !== "Fertig";
  // 16 in, not the phone's 8 pt page margin: a sheet's corner is rounded (38 pt on iOS 26 phones), and the buttons sit in its curve.
  const inset = Math.max(SPACE.l, side);
  // The ends as wide as their labels (at least `SIDE_MIN`), and the title's words, at the size `Txt` draws them.
  const size = TYPE.body * textScale("body", fontScale);
  const end = (label: string | null, face: "regular" | "semibold") =>
    Math.max(SIDE_MIN, label ? textWidth(label, face, size) : 0);
  const start = end(cancels ? closeLabel : null, "regular");
  const finish = end(action ? action.label : cancels ? null : closeLabel, "semibold");
  const { words, space } = titleWords(title, size);
  const under = layout !== "row";
  const close = (
    <Pressable
      onPress={onClose}
      hitSlop={12}
      accessibilityRole="button"
      style={[styles.side, cancels ? styles.start : styles.end]}
    >
      <Txt variant={cancels ? "body" : "rowTitle"} tone="accentText" numberOfLines={1}>
        {closeLabel}
      </Txt>
    </Pressable>
  );
  // The sheet's heading, so VoiceOver finds it by the headings rotor wherever it stands: under the buttons it comes after them
  // in reading order ("Fertig" first), as it is drawn.
  const titleText = (
    <View accessible accessibilityRole="header" style={under ? null : styles.title}>
      <Txt
        variant="rowTitle"
        style={under ? styles.titleUnder : styles.titleText}
        numberOfLines={under ? undefined : TITLE_LINES}
      >
        {title}
      </Txt>
    </View>
  );
  const actionButton = action ? (
    <Pressable
      onPress={action.onPress}
      disabled={action.disabled}
      hitSlop={12}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!action.disabled }}
      style={[
        styles.side,
        styles.end,
        layout === "stacked" ? styles.ownLine : null,
        { opacity: action.disabled ? DISABLED_OPACITY : 1 },
      ]}
    >
      <Txt variant="rowTitle" tone="accentText" numberOfLines={1}>
        {action.label}
      </Txt>
    </Pressable>
  ) : null;
  // What the bar draws, and nothing else: the row's gaps are what `sheetBarLayout` counted.
  const drawn = sheetBarParts(layout, {
    cancels,
    close,
    title: titleText,
    action: actionButton,
    empty: () => <View style={styles.side} />,
  });
  return (
    <View
      style={[styles.bar, { borderBottomColor: colors.border, paddingHorizontal: inset }]}
      onLayout={(e) =>
        setLayout(
          sheetBarLayout({
            width: e.nativeEvent.layout.width - 2 * inset,
            start,
            end: finish,
            words,
            space,
            gap: SPACE.s,
            action: !!action,
          }),
        )
      }
    >
      <View style={styles.row}>
        {drawn.row.map(({ part, element }) => (
          <Fragment key={part}>{element}</Fragment>
        ))}
      </View>
      {drawn.ownLine}
      {drawn.under}
    </View>
  );
}

/** Both ends at least this wide, so a short title stays centred; longer labels ("Hinzufügen") take the room they need. */
const SIDE_MIN = 72;

const styles = StyleSheet.create({
  bar: { borderBottomWidth: StyleSheet.hairlineWidth },
  // 56 pt with the bar's line, as one row; the ends apart where the title is under (in the row it fills the space between).
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACE.s,
    minHeight: 56 - StyleSheet.hairlineWidth,
  },
  title: { flex: 1 },
  titleText: { textAlign: "center" },
  titleUnder: { textAlign: "center", paddingBottom: SPACE.m },
  side: { minWidth: SIDE_MIN, minHeight: 44, justifyContent: "center", flexShrink: 0 },
  start: { alignItems: "flex-start" },
  end: { alignItems: "flex-end" },
  // The action on its own line, at the bar's right as in the row.
  ownLine: { alignSelf: "flex-end" },
});
