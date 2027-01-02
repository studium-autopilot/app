import { Canvas, Fill } from "@shopify/react-native-skia";
import { Image, StyleSheet } from "react-native";
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated";

export interface FirstPictureProps {
  uri: string;
  /** 0 until it comes, 1 while it stands, 0 once the ground itself lies in its place. */
  dawn: SharedValue<number>;
  hidden: boolean;
  /** It can be shown, or never will be. */
  onLoad: () => void;
}

/**
 * The road as it lies there at the very first, as one picture: the student looks at it while the ground is made ready to move. An
 * ordinary picture and no canvas: the first canvas of all waits for the graphics chip, which is what this one is there to bridge.
 */
export function FirstPicture({ uri, dawn, hidden, onLoad }: FirstPictureProps) {
  const shown = useAnimatedStyle(() => ({ opacity: hidden ? 0 : dawn.value }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, shown]} pointerEvents="none" accessible={false}>
      <Image
        source={{ uri }}
        style={StyleSheet.absoluteFill}
        resizeMode="stretch"
        fadeDuration={0}
        onLoad={onLoad}
        onError={onLoad}
      />
    </Animated.View>
  );
}

/**
 * The first canvas on the screen waits until the graphics chip has started, and everything that moves waits with it: up to two
 * seconds on a slow phone. This one does the waiting while the first picture stands there and nothing has to move.
 */
export function WakesChip() {
  return (
    <Canvas style={styles.chip} pointerEvents="none" accessible={false}>
      <Fill color="transparent" />
    </Canvas>
  );
}

const styles = StyleSheet.create({ chip: { position: "absolute", width: 1, height: 1 } });
