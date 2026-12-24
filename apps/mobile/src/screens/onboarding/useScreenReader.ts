import { useEffect, useState } from "react";
import { AccessibilityInfo, Platform } from "react-native";

type ReaderInfo = {
  isScreenReaderEnabled(): Promise<boolean>;
  addEventListener(event: "screenReaderChanged", heard: (on: boolean) => void): { remove(): void };
};

/** Tells `set` whether a screen reader is on, now and whenever that changes, until the returned stop. */
export function watchScreenReader(info: ReaderInfo, set: (on: boolean) => void): () => void {
  let asking = true;
  const answer = (on: boolean) => {
    if (asking) set(on);
  };
  const changed = info.addEventListener("screenReaderChanged", (on) => {
    // Newer than an answer still on its way.
    asking = false;
    set(on);
  });
  info.isScreenReaderEnabled().then(answer, () => answer(false));
  return () => {
    asking = false;
    changed.remove();
  };
}

/**
 * Whether VoiceOver or TalkBack reads the screen; null until the system has answered. False on the web, whose browser doesn't tell
 * (react-native-web answers yes for everyone).
 */
export function useScreenReader(): boolean | null {
  const [on, setOn] = useState<boolean | null>(Platform.OS === "web" ? false : null);
  useEffect(() => (Platform.OS === "web" ? undefined : watchScreenReader(AccessibilityInfo, setOn)), []);
  return on;
}
