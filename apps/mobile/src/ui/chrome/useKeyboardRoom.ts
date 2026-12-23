import { useEffect, useRef, useState } from "react";
import { AppState, TextInput, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import { nudgedInset, staleKeyboardRoom } from "./keyboardRoom";

/** The text field that has focus, to measure where it stands; null without one. */
export const focusedField = () => TextInput.State.currentlyFocusedInput() ?? null;

/**
 * One of the app's React Native fields has focus: the one sign of a keyboard that is up which can't get stuck. React Native's
 * `Keyboard.isVisible()` is cleared only by `keyboardDidHide`, so a keyboard that left without its events (the very case this
 * hook is for) kept it true and the stale room with it (re-review 18.11.). A native control's keyboard, whose focus React
 * Native doesn't see, doesn't count: the compact time pickers of a new event (`DateTimeRow`, SwiftUI's) may raise a number pad
 * (not checked on a device). If one does and the sheet is scrolled while it is up, the room under the pad goes, so the sheet's
 * last rows can't be scrolled above it until it leaves; no stale room stays behind (review 20.11.).
 */
const fieldFocused = () => focusedField() !== null;

/**
 * A keyboard page's own bottom inset (`bottom`, for the scroll view's `contentInset`) and the check its scroll events run
 * (`check`): once the room a keyboard left is stale (`staleKeyboardRoom`), the page sets its inset again, and the scroll view
 * ends where its content does. A keyboard counts as up while a field has focus (`fieldFocused`). When the app becomes active
 * again, the page sets its inset again without waiting for a scroll unless a field has focus: a student resting in a stale gap
 * gets it cleared, and a keyboard that went away while the app was inactive (the screenshot and TestFlight feedback screens)
 * may have left no event behind.
 */
export function useKeyboardRoom(active: boolean): {
  bottom: number;
  check: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
} {
  const [own, setOwn] = useState(0);
  // The inset last committed, which a nudge sets the other value than (`nudgedInset`).
  const committed = useRef(0);
  useEffect(() => {
    committed.current = own;
  }, [own]);
  useEffect(() => {
    if (!active) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active" && !fieldFocused()) setOwn(nudgedInset(committed.current));
    });
    return () => subscription.remove();
  }, [active]);
  const check = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    // The web has no content inset.
    const inset = event.nativeEvent.contentInset?.bottom ?? 0;
    if (!active || inset <= own + 1) return;
    if (staleKeyboardRoom({ inset, own, keyboard: fieldFocused() })) setOwn(nudgedInset(committed.current));
  };
  return { bottom: own, check };
}
