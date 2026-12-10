import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, StyleSheet } from "react-native";
import { keyboardAvoidance } from "./keyboardRoom";

/**
 * Room for Android's keyboard under a page or sheet with fields. iOS's scroll views lift a focused field themselves
 * (`automaticallyAdjustKeyboardInsets`, iOS only); Android draws edge to edge, so its window no longer shrinks for the keyboard
 * and a field near the end lay under it. Elsewhere it adds nothing.
 */
export function KeyboardPadding({ active, children }: { active: boolean; children: ReactNode }) {
  const behavior = keyboardAvoidance(Platform.OS, active);
  if (!behavior) return children;
  return (
    <KeyboardAvoidingView style={styles.fill} behavior={behavior}>
      {children}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
