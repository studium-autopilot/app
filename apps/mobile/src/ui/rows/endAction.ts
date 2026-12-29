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
export function endAction(
  end: ToggleEnd | null | undefined,
  pressable: boolean,
): {
  accessibilityActions: AccessibilityActionInfo[];
  onAccessibilityAction: (event: AccessibilityActionEvent) => void;
  checked: boolean;
} | null {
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

/** Something a row does besides opening ("Löschen"), by a name of its own within the row. */
export interface RowAction {
  name: string;
  label: string;
  run: () => void;
}

type Spoken = Pick<NonNullable<ReturnType<typeof endAction>>, "accessibilityActions" | "onAccessibilityAction">;

/** The end's toggle and the row's own actions as one list. */
export function rowActions(toggle: Spoken | null, actions: readonly RowAction[] | undefined): Spoken | null {
  if (!actions?.length) return toggle;
  return {
    accessibilityActions: [
      ...(toggle?.accessibilityActions ?? []),
      ...actions.map(({ name, label }) => ({ name, label })),
    ],
    onAccessibilityAction: (event) => {
      const action = actions.find(({ name }) => name === event.nativeEvent.actionName);
      if (action) action.run();
      else toggle?.onAccessibilityAction(event);
    },
  };
}

/** A row's end as the row's own state reads it. */
type StateEnd =
  | { kind: "check" | "select"; checked: boolean; label?: string; onToggle?: () => void }
  | { kind: "pick"; picked: boolean }
  | { kind: "disclosure"; open: boolean }
  | { kind: string };

/**
 * What a pressable row's state says of its end: a choice made ("Auswählen", the checkmark of one of several, a list's unlabelled
 * check) is selected; a labelled check that toggles (a chapter, a to-do) is checked or not, beside its action; a row that opens in
 * place is expanded or not.
 */
export function endState(
  end: StateEnd | null | undefined,
  selected = false,
): { selected?: true; checked?: boolean; expanded?: boolean } {
  const state: { selected?: true; checked?: boolean; expanded?: boolean } = {};
  if (selected) state.selected = true;
  if (!end) return state;
  if ("picked" in end && end.picked) state.selected = true;
  if ("open" in end) state.expanded = end.open;
  if ("checked" in end) {
    if (end.kind === "select" && end.checked) state.selected = true;
    if (end.kind === "check" && !end.label && end.checked) state.selected = true;
    if (end.kind === "check" && end.label && end.onToggle) state.checked = end.checked;
  }
  return state;
}
