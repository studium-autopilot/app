import { useEffect, type ComponentRef, type RefObject } from "react";
import { AccessibilityInfo, type View } from "react-native";

export interface DialogFocusOptions {
  open: boolean;
  returnFocusRef?: RefObject<ComponentRef<typeof View> | null>;
  arrowNavigation?: boolean;
}

/**
 * Moves screen-reader accessibility focus into a modal overlay when it opens (`useDialogFocus.web.ts` additionally manages
 * keyboard focus entry, Tab containment, optional Arrow-key navigation, and focus restoration to the trigger on close).
 */
export function useDialogFocus(
  containerRef: RefObject<ComponentRef<typeof View> | null>,
  { open }: DialogFocusOptions,
): void {
  useEffect(() => {
    if (!open) return;
    const node = containerRef.current;
    if (node && typeof AccessibilityInfo.sendAccessibilityEvent === "function") {
      AccessibilityInfo.sendAccessibilityEvent(node, "focus");
    }
  }, [containerRef, open]);
}
