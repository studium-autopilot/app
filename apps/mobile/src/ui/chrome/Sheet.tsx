import { useEffect, useRef, type ReactNode } from "react";
import { Modal, Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardPadding } from "./KeyboardPadding";
import { SheetBar } from "./SheetBar";
import { dismissedByHand } from "./sheetDismiss";
import { useSheetCover } from "./sheetCover";
import { useSheetFloat } from "./sheetFloat";
import { useEscape } from "./useEscape";
import { PaneWidthProvider } from "../tokens/paneWidth";
import { SPACE } from "../tokens/theme";
import { useLayout } from "../tokens/useLayout";
import { useTheme } from "../tokens/useTheme";

export interface SheetProps {
  visible: boolean;
  title: string;
  onClose: () => void;
  /** Label of the close button, "Fertig" by default. */
  closeLabel?: string;
  /** Once the sheet has gone: the moment to open a route from it (iOS presents nothing over a sheet still closing). */
  onDismissed?: () => void;
  children: ReactNode;
}

/** A small native page sheet for filters and steps that aren't a route of their own. It lies over the window, not in the page. */
export function Sheet(props: SheetProps) {
  return (
    <PaneWidthProvider value={null}>
      <WindowSheet {...props} />
    </PaneWidthProvider>
  );
}

function WindowSheet({ visible, title, onClose, closeLabel = "Fertig", onDismissed, children }: SheetProps) {
  const { colors } = useTheme();
  // The page's margin, as `Screen` and `SheetScreen` have it: at least the safe area's side, which a sheet on an iPhone in
  // landscape spans.
  const { margin } = useLayout();
  // A page sheet on iOS begins below the status bar; Android's Modal fills the screen edge to edge, so its bar starts under the
  // status bar's height, or "Fertig" lies in the bar, which takes its taps (as `Screen` does for a page).
  const insets = useSafeAreaInsets();
  const top = Platform.OS === "android" ? insets.top : 0;
  useSheetCover(visible);
  const Float = useSheetFloat();
  // iOS alone: an Android Modal and the Windows app's hear Esc themselves.
  useEscape(onClose, visible && Platform.OS === "ios");
  // `Modal.onDismiss` is iOS's alone: elsewhere the sheet says it has gone once it closes.
  const wasVisible = useRef(visible);
  const dismissed = useRef(onDismissed);
  dismissed.current = onDismissed;
  useEffect(() => {
    if (dismissedByHand(Platform.OS, wasVisible.current, visible)) dismissed.current?.();
    wasVisible.current = visible;
  }, [visible]);
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
      onDismiss={Platform.OS === "ios" ? onDismissed : undefined}
    >
      <View style={[styles.sheet, { backgroundColor: colors.bg, paddingTop: top }]}>
        <SheetBar title={title} closeLabel={closeLabel} onClose={onClose} />
        <KeyboardPadding active>
          <ScrollView
            contentContainerStyle={[styles.content, { paddingHorizontal: margin }]}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets
          >
            {children}
          </ScrollView>
        </KeyboardPadding>
        {Float ? <Float /> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { flex: 1 },
  content: { padding: SPACE.l, gap: SPACE.l, paddingBottom: SPACE.xxl * 2 },
});
