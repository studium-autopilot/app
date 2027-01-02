import { useState } from "react";
import { Image, StyleSheet, type ViewStyle } from "react-native";
import Animated from "react-native-reanimated";
import loginDark from "../../../../../assets/start/login-dark.jpg";
import loginLight from "../../../../../assets/start/login-light.jpg";
import startDark from "../../../../../assets/start/start-dark.jpg";
import startLight from "../../../../../assets/start/start-light.jpg";
import { useTheme } from "../../../../ui";

const PICTURES = {
  light: { start: startLight, login: loginLight },
  dark: { start: startDark, login: loginDark },
} as const;

/** Not seen, but painted: a picture as large as the window takes too long to paint at the moment it is needed. */
const READY = 0.004;
/** On a layer of its own it isn't painted anew when it fades or when something over it moves. */
const LAYER = { willChange: "opacity" } as ViewStyle;

/**
 * The road as pictures the app brings along, for the browser and the Windows app: drawn by the same code as the phones' road, in the
 * light of an October afternoon. Painting a picture as large as the window for the first time is seen as a stop on a busy PC:
 * the sign-in's picture lies ready over the start's and only its opacity changes.
 */
export function Stills({ of }: { of: "start" | "login" | null }) {
  const pictures = PICTURES[useTheme().scheme];
  const [last, setLast] = useState(of);
  if (of && of !== last) setLast(of);
  const [drawn, setDrawn] = useState(false);
  // Side by side, not one in the other: a group that fades is put together anew for every frame.
  return (
    <>
      <Still source={pictures.start} shown={of && drawn ? 1 : 0} atOnce={!of && last === "login"} onLoad={setDrawn} />
      <Still source={pictures.login} shown={of === "login" ? 1 : of ? READY : 0} />
    </>
  );
}

interface StillProps {
  source: number;
  shown: number;
  /** Under the other picture nobody sees it go. */
  atOnce?: boolean;
  onLoad?: (drawn: true) => void;
}

function Still({ source, shown, atOnce = false, onLoad }: StillProps) {
  const fade = { opacity: shown, transitionProperty: "opacity", transitionDuration: atOnce ? 0 : 250 } as const;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, LAYER, fade]} pointerEvents="none" accessible={false}>
      <Image source={source} style={styles.picture} resizeMode="cover" onLoad={() => onLoad?.(true)} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({ picture: { width: "100%", height: "100%" } });
