import { useEffect, useRef, useState } from "react";
import { Keyboard, type HostInstance } from "react-native";

/** How long Android's scroll view takes to bring the focused field into view after it got smaller (250 ms), and a bit. */
const SCROLL_MS = 300;

/**
 * How much of a view the keyboard covers, both measured in the window. React Native's `KeyboardAvoidingView` takes the view's
 * place in its parent for its place in the window: in a sheet, which begins below the status bar, its room was short by that much
 * and the keyboard lay over the field being typed in.
 *
 * A keyboard that grows while it is up (the password bar) is followed only once the scroll to the field is over: smaller again in
 * the middle of it, Android's scroll view takes the field for one that wasn't in view and leaves it under the keyboard.
 */
export function useKeyboardCover() {
  const view = useRef<HostInstance>(null);
  /** The keyboard's upper edge; null while none is up. */
  const top = useRef<number | null>(null);
  const [covered, setCovered] = useState(0);
  const measure = () =>
    view.current?.measureInWindow((_x, y, _width, height) =>
      setCovered(top.current === null ? 0 : Math.max(0, y + height - top.current)),
    );
  useEffect(() => {
    let settled = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const at = (edge: number | null) => {
      const now = Date.now();
      const wait = edge === null ? 0 : Math.max(0, settled - now);
      settled = now + wait + SCROLL_MS;
      clearTimeout(timer);
      const apply = () => {
        top.current = edge;
        measure();
      };
      if (wait) timer = setTimeout(apply, wait);
      else apply();
    };
    const shown = Keyboard.addListener("keyboardDidShow", (event) => at(event.endCoordinates.screenY));
    const hidden = Keyboard.addListener("keyboardDidHide", () => at(null));
    return () => {
      clearTimeout(timer);
      shown.remove();
      hidden.remove();
    };
  }, []);
  return { view, covered, measure };
}
