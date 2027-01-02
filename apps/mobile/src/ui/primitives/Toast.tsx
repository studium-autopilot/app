import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Txt } from "./Text";
import { RADIUS, SPACE } from "../tokens/theme";
import { useTheme } from "../tokens/useTheme";

interface ToastMessage {
  text: string;
  action?: { label: string; onPress: () => void };
  /** What it says is still under way: it stays until the next message, which says how that ended. */
  working?: boolean;
}

const ToastContext = createContext<(message: ToastMessage) => void>(() => undefined);

/** Only in reply to an action or on an error: one sentence, optionally one action. */
export function useToast(): (message: ToastMessage) => void {
  return useContext(ToastContext);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<ToastMessage | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((next: ToastMessage) => {
    if (timer.current) clearTimeout(timer.current);
    setMessage(next);
    timer.current = next.working ? null : setTimeout(() => setMessage(null), 4000);
  }, []);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const value = useMemo(() => show, [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      {message ? <ToastView message={message} onClose={() => setMessage(null)} /> : null}
    </ToastContext.Provider>
  );
}

function ToastView({ message, onClose }: { message: ToastMessage; onClose: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: insets.bottom + 72 }]}>
      <View style={[styles.toast, { backgroundColor: colors.text }]} accessibilityLiveRegion="polite">
        <Txt variant="meta" style={[styles.text, { color: colors.bg }]}>
          {message.text}
        </Txt>
        {message.action ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              message.action?.onPress();
              onClose();
            }}
            hitSlop={8}
          >
            <Txt variant="meta" weight="semibold" style={{ color: colors.bg }}>
              {message.action.label}
            </Txt>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: SPACE.l, right: SPACE.l, alignItems: "center" },
  toast: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACE.m,
    borderRadius: RADIUS.card,
    paddingVertical: SPACE.m,
    paddingHorizontal: SPACE.l,
    maxWidth: 520,
  },
  text: { flexShrink: 1 },
});
