import type { ReactNode } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { useKeyboardCover } from "./useKeyboardCover";

/**
 * Room for Android's keyboard under a page or sheet with fields. iOS's scroll views lift a focused field themselves
 * (`automaticallyAdjustKeyboardInsets`, iOS only); Android draws edge to edge, so its window no longer shrinks for the keyboard
 * and a field near the end lay under it. Elsewhere it adds nothing.
 */
export function KeyboardPadding({ active, children }: { active: boolean; children: ReactNode }) {
  return Platform.OS === "android" && active ? <AndroidRoom>{children}</AndroidRoom> : children;
}

function AndroidRoom({ children }: { children: ReactNode }) {
  const { view, covered, measure } = useKeyboardCover();
  return (
    <View ref={view} style={[styles.fill, { paddingBottom: covered }]} onLayout={measure} collapsable={false}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
