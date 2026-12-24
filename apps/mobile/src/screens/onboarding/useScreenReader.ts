import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform } from "react-native";

/**
 * Whether VoiceOver or TalkBack reads the screen; null until the system has answered. False on the web, whose browser doesn't tell
 * (react-native-web answers yes for everyone).
 */
export function useScreenReader(): boolean | null {
  const [on, setOn] = useState<boolean | null>(Platform.OS === "web" ? false : null);
  useEffect(() => {
    if (Platform.OS === "web") return;
    let live = true;
    const answer = (value: boolean) => live && setOn(value);
    AccessibilityInfo.isScreenReaderEnabled().then(answer, () => answer(false));
    const changed = AccessibilityInfo.addEventListener("screenReaderChanged", setOn);
    return () => {
      live = false;
      changed.remove();
    };
  }, []);
  return on;
}
