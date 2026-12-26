import { useRef, useState, type ReactNode } from "react";
import { Animated, StyleSheet, View, type GestureResponderEvent } from "react-native";

const SIZE = 54;

/** Only on the branch trial/onboarding: shows the finger in the recordings. */
export function TouchDots({ children }: { children: ReactNode }) {
  const [shown] = useState(() => new Animated.Value(0));
  const [at] = useState(() => new Animated.ValueXY({ x: -SIZE, y: -SIZE }));
  const fading = useRef<Animated.CompositeAnimation | null>(null);
  const put = ({ nativeEvent: { pageX, pageY } }: GestureResponderEvent) =>
    at.setValue({ x: pageX - SIZE / 2, y: pageY - SIZE / 2 });
  const go = () => {
    fading.current = Animated.timing(shown, { toValue: 0, delay: 160, duration: 220, useNativeDriver: false });
    fading.current.start();
  };
  return (
    <View
      style={styles.fill}
      onTouchStart={(event) => {
        fading.current?.stop();
        put(event);
        shown.setValue(1);
      }}
      onTouchMove={put}
      onTouchEnd={go}
      onTouchCancel={go}
    >
      {children}
      <Animated.View
        pointerEvents="none"
        accessible={false}
        importantForAccessibility="no-hide-descendants"
        style={[styles.dot, { opacity: shown, transform: at.getTranslateTransform() }]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  dot: {
    position: "absolute",
    zIndex: 100,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    borderWidth: 2,
    borderColor: "rgba(255, 255, 255, 0.85)",
    backgroundColor: "rgba(110, 125, 150, 0.5)",
  },
});
