import { useEffect, useRef, useState } from "react";
import { Keyboard, type HostInstance } from "react-native";

/**
 * How much of a view the keyboard covers, both measured in the window. React Native's `KeyboardAvoidingView` takes the view's
 * place in its parent for its place in the window: in a sheet, which begins below the status bar, its room was short by that much
 * and the keyboard lay over the field being typed in.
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
    const at = (edge: number | null) => {
      top.current = edge;
      measure();
    };
    const shown = Keyboard.addListener("keyboardDidShow", (event) => at(event.endCoordinates.screenY));
    const hidden = Keyboard.addListener("keyboardDidHide", () => at(null));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);
  return { view, covered, measure };
}
