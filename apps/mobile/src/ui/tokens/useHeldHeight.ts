import { useCallback, useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import { heldHeight } from "./layout";

/** A block that never gets shorter while it is shown (`heldHeight`): spread `style` and `onLayout` onto its View. */
export function useHeldHeight(): { style: { minHeight: number }; onLayout: (event: LayoutChangeEvent) => void } {
  const [held, setHeld] = useState(0);
  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const measured = event.nativeEvent.layout.height;
    setHeld((current) => heldHeight(current, measured));
  }, []);
  return { style: { minHeight: held }, onLayout };
}
