import type { AccessibilityActionEvent } from "react-native";
import { describe, expect, it, vi } from "vitest";
import { endAction, endState } from "./endAction";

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

describe("endState", () => {
  const toggle = () => undefined;
  it("reads a labelled check that toggles as checked, not selected", () => {
    expect(endState({ kind: "check", checked: true, label: "Kapitel abhaken", onToggle: toggle })).toEqual({
      checked: true,
    });
    expect(endState({ kind: "check", checked: false, label: "Kapitel abhaken", onToggle: toggle })).toEqual({
      checked: false,
    });
  });

  it("reads a choice made as selected", () => {
    expect(endState({ kind: "select", checked: true, onToggle: toggle })).toEqual({ selected: true });
    expect(endState({ kind: "check", checked: true, onToggle: toggle })).toEqual({ selected: true });
    expect(endState({ kind: "pick", picked: true })).toEqual({ selected: true });
    expect(endState({ kind: "select", checked: false, onToggle: toggle })).toEqual({});
  });

  it("says of a row that opens in place whether it is open", () => {
    expect(endState({ kind: "disclosure", open: true })).toEqual({ expanded: true });
    expect(endState({ kind: "disclosure", open: false })).toEqual({ expanded: false });
  });

  it("leaves a state that isn't a control, and keeps the row's own selection", () => {
    expect(endState({ kind: "check", checked: true, label: "laut Alma angemeldet" })).toEqual({});
    expect(endState({ kind: "chevron" }, true)).toEqual({ selected: true });
    expect(endState(null)).toEqual({});
  });
});
