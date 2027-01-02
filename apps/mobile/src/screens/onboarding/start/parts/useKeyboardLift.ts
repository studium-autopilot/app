import { useEffect } from "react";
import { Keyboard, Platform } from "react-native";
import { Easing, useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";

/** How high the keyboard stands, moving with it. */
export function useKeyboardLift(): SharedValue<number> {
  const lift = useSharedValue(0);
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const to = (height: number, duration: number) =>
      (lift.value = withTiming(height, { duration: duration || 250, easing: Easing.bezier(0.38, 0.7, 0.125, 1) }));
    const up = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (event) =>
      to(event.endCoordinates.height, event.duration),
    );
    const down = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", (event) => to(0, event.duration));
    return () => {
      up.remove();
      down.remove();
    };
  }, [lift]);
  return lift;
}
