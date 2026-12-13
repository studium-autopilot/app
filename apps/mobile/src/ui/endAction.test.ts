import type { AccessibilityActionEvent } from "react-native";
import { describe, expect, it, vi } from "vitest";
import { endAction } from "./endAction";

const event = (actionName: string) => ({ nativeEvent: { actionName } }) as AccessibilityActionEvent;

describe("endAction", () => {
  it("gives a pressable row its circle's toggle as an action, with the circle's label and state", () => {
    const onToggle = vi.fn();
    const action = endAction({ checked: true, onToggle, label: "Fachschaft folgen" }, true);
    expect(action?.accessibilityActions).toEqual([{ name: "toggle", label: "Fachschaft folgen" }]);
    expect(action?.checked).toBe(true);
    action?.onAccessibilityAction(event("toggle"));
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("leaves other actions to the row", () => {
    const onToggle = vi.fn();
    endAction({ checked: false, onToggle }, true)?.onAccessibilityAction(event("activate"));
    expect(onToggle).not.toHaveBeenCalled();
  });

  it("adds nothing where the circle is its own element or no control", () => {
    expect(endAction({ checked: false, onToggle: () => undefined, label: "Abhaken" }, false)).toBeNull();
    expect(endAction({ checked: true, label: "laut Alma angemeldet" }, true)).toBeNull();
    expect(endAction(null, true)).toBeNull();
  });
});
