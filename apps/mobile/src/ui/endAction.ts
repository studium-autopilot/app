import type { AccessibilityActionEvent, AccessibilityActionInfo } from "react-native";

/** A row end that toggles: the check circle of a to-do, a chapter, a group to follow. */
interface ToggleEnd {
  checked: boolean;
  onToggle?: () => void;
  label?: string;
}

/**
 * VoiceOver and TalkBack read a pressable row as one button, the check circle inside it too, so the circle can't be reached on its
 * own. The row then carries the circle's toggle as an action of its own (swipe up or down, the actions menu) and its state.
 */
export function endAction(end: ToggleEnd | null | undefined, pressable: boolean): { accessibilityActions: AccessibilityActionInfo[]; onAccessibilityAction: (event: AccessibilityActionEvent) => void; checked: boolean } | null {
  const toggle = end?.onToggle;
  if (!pressable || !end || !toggle) return null;
  return {
    accessibilityActions: [{ name: "toggle", label: end.label ?? "Auswählen" }],
    onAccessibilityAction: (event) => {
      if (event.nativeEvent.actionName === "toggle") toggle();
    },
    checked: end.checked,
  };
}
