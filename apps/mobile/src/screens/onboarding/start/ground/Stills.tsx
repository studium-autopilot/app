import { useEffect } from "react";
import { Image, StyleSheet } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import loginDark from "../../../../../assets/start/login-dark.jpg";
import loginLight from "../../../../../assets/start/login-light.jpg";
import startDark from "../../../../../assets/start/start-dark.jpg";
import startLight from "../../../../../assets/start/start-light.jpg";
import { useTheme } from "../../../../ui";
import { FADES } from "../parts/Show";

const PICTURES = {
  light: { start: startLight, login: loginLight },
  dark: { start: startDark, login: loginDark },
} as const;

/** The road as pictures the app brings along: drawn by the same code as the phones' road, in the light of an October afternoon. */
export function Stills({ of }: { of: "start" | "login" | null }) {
  const pictures = PICTURES[useTheme().scheme];
  return (
    <>
      <Still source={pictures.start} on={of === "start"} />
      <Still source={pictures.login} on={of === "login"} />
    </>
  );
}

function Still({ source, on }: { source: number; on: boolean }) {
  const seen = useSharedValue(0);
  const loaded = useSharedValue(0);
  useEffect(() => {
    seen.value = withTiming(on ? 1 : 0, { duration: 320, ...FADES });
  }, [on, seen]);
  const shown = useAnimatedStyle(() => ({ opacity: seen.value * loaded.value }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, shown]} pointerEvents="none" accessible={false}>
      <Image
        source={source}
        style={styles.picture}
        resizeMode="cover"
        fadeDuration={0}
        onLoad={() => (loaded.value = withTiming(1, { duration: 200, ...FADES }))}
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ picture: { width: "100%", height: "100%" } });
