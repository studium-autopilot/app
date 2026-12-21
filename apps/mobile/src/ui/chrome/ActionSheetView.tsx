import { Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { SheetModel, SheetRow } from "./dialogModel";
import { Txt } from "../primitives/Text";
import { RADIUS, SCRIM, SPACE } from "../tokens/theme";
import { useEscape } from "./useEscape";
import { useTheme } from "../tokens/useTheme";

/** Android's touch target (48 dp), above iOS's 44 pt. */
const ROW_HEIGHT = 48;
/** The share of the window a long sheet takes at most before its rows scroll. */
const MAX_SHARE = 0.8;
/** The Windows app's window is wide: the sheet stands in its middle as a card of a menu's width, not a band across its foot. */
const CENTRED = Platform.OS === "web";
const CARD_WIDTH = 400;

/**
 * Android's action sheet (`actionSheet.android.ts`): a bottom sheet with the options in their order, a destructive one in `bad`,
 * a disabled one faint and not tappable, and the cancel option apart at the end. The back button and a tap on the scrim answer
 * null (the caller's cancel). On the web (the Windows app) it is a card in the window's middle, every corner round, and a row
 * shows that it is pressed.
 */
export function ActionSheetView({ sheet, onAnswer }: { sheet: SheetModel; onAnswer: (index: number | null) => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const dismiss = () => onAnswer(null);
  useEscape(dismiss);
  return (
    <Modal
      transparent
      visible
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={dismiss}
    >
      <View style={[styles.fill, CENTRED ? styles.centred : null]}>
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: SCRIM }]}
          onPress={dismiss}
          accessible={false}
          importantForAccessibility="no"
        />
        <View
          accessibilityViewIsModal
          role="dialog"
          aria-label={CENTRED ? sheet.title : undefined}
          style={[
            styles.panel,
            { backgroundColor: colors.card, paddingBottom: insets.bottom + SPACE.s, maxHeight: height * MAX_SHARE },
            CENTRED ? [styles.card, { width: Math.min(CARD_WIDTH, width - 2 * SPACE.xl) }] : null,
          ]}
        >
          {sheet.title || sheet.message ? (
            <View style={styles.head}>
              {sheet.title ? (
                <View accessible accessibilityRole="header">
                  <Txt variant="label" tone="muted">
                    {sheet.title}
                  </Txt>
                </View>
              ) : null}
              {sheet.message ? (
                <Txt variant="meta" tone="muted">
                  {sheet.message}
                </Txt>
              ) : null}
            </View>
          ) : null}
          <ScrollView bounces={false}>
            {sheet.rows.map((row) => (
              <SheetRowView key={row.index} row={row} onPress={() => onAnswer(row.index)} />
            ))}
          </ScrollView>
          {sheet.cancel ? (
            <>
              <View style={[styles.rule, { backgroundColor: colors.border }]} />
              <SheetRowView row={sheet.cancel} onPress={() => onAnswer(sheet.cancel?.index ?? null)} />
            </>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

function SheetRowView({ row, onPress }: { row: SheetRow; onPress: () => void }) {
  const { colors } = useTheme();
  const tone = row.disabled ? "faint" : row.role === "destructive" ? "bad" : "text";
  return (
    <Pressable
      onPress={onPress}
      disabled={row.disabled}
      accessibilityRole="button"
      accessibilityLabel={row.label}
      accessibilityState={{ disabled: row.disabled }}
      android_ripple={{ color: colors.border }}
      style={({ pressed }) => [styles.row, CENTRED && pressed ? { backgroundColor: colors.surface2 } : null]}
    >
      <Txt variant={row.role === "cancel" ? "rowTitle" : "body"} tone={tone}>
        {row.label}
      </Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: "flex-end" },
  centred: { justifyContent: "center", alignItems: "center" },
  card: { borderRadius: RADIUS.overlay },
  panel: {
    borderTopLeftRadius: RADIUS.overlay,
    borderTopRightRadius: RADIUS.overlay,
    overflow: "hidden",
    paddingTop: SPACE.s,
  },
  head: { gap: SPACE.xs, paddingHorizontal: SPACE.xl, paddingTop: SPACE.m, paddingBottom: SPACE.s },
  row: { minHeight: ROW_HEIGHT, justifyContent: "center", paddingHorizontal: SPACE.xl, paddingVertical: SPACE.m },
  rule: { height: StyleSheet.hairlineWidth, marginVertical: SPACE.xs },
});
