/**
 * Web harness and the Windows app (`swift-ui.js`): Popover and BottomSheet as an overlay (`dialog`) while open, above the page or
 * sheet they open from as the native ones are, in the system's corners (`SYSTEM_RADIUS`). A click on the dimmed page beside it
 * or Escape closes it through `onIsPresentedChange(false)`, as a swipe down or a tap beside it does on iOS: a window narrowed
 * below an iPad's width while ≡'s sheet was open left no other way out.
 */
import React from "react";
import { Pressable, View } from "react-native";
import { SYSTEM_RADIUS } from "../src/ui/radius";
import { openMenus, overlayKey } from "./overlayKeys.js";

const h = React.createElement;

/** The Host's `colorScheme`, for the surfaces its sheet and popover draw. */
export const Scheme = React.createContext(undefined);
/** The system's surfaces in the Host's appearance (iOS's grouped background and its elevated dark one). */
export const SURFACE = { light: "#ffffff", dark: "#2c2c2e" };

const OVERLAY = { position: "fixed", zIndex: 1000, left: 0, right: 0, bottom: 0, maxHeight: "80%", overflowY: "auto", backgroundColor: "#fff", borderRadius: 12 };
/** A sheet from the bottom with the phone's sheet corners at the top; a popover above ≡ at the bottom right, round all over. */
const PLACES = {
  sheet: { borderRadius: 0, borderTopLeftRadius: SYSTEM_RADIUS.sheet, borderTopRightRadius: SYSTEM_RADIUS.sheet, maxHeight: "none" },
  popover: { left: "auto", right: 12, bottom: 84, borderRadius: SYSTEM_RADIUS.popover, overflow: "hidden" },
};
/** Under the overlay: the page dimmed behind a sheet, clear behind a popover; a click on it closes the overlay. */
const SCRIM = { position: "fixed", top: 0, right: 0, bottom: 0, left: 0, zIndex: 999, cursor: "default" };
const DIM = { sheet: "rgba(0,0,0,.2)", popover: "transparent" };

function Overlay({ place, onClose, children }) {
  const scheme = React.useContext(Scheme);
  const close = React.useRef(onClose);
  close.current = onClose;
  React.useEffect(() => {
    const key = (event) => {
      const action = overlayKey(event, openMenus.count);
      if (action === "ignore") return;
      event.stopImmediatePropagation();
      event.preventDefault();
      if (action === "close") close.current?.();
    };
    globalThis.addEventListener("keydown", key, true);
    globalThis.addEventListener("keyup", key, true);
    return () => {
      globalThis.removeEventListener("keydown", key, true);
      globalThis.removeEventListener("keyup", key, true);
    };
  }, []);
  return h(
    React.Fragment,
    null,
    h(Pressable, { accessible: false, "aria-hidden": true, onPress: () => close.current?.(), style: [SCRIM, { backgroundColor: DIM[place] }] }),
    h(View, { role: "dialog", style: [OVERLAY, PLACES[place], scheme ? { backgroundColor: SURFACE[scheme] } : null, { boxShadow: "0 -4px 20px rgba(0,0,0,.25)" }] }, children),
  );
}

export function BottomSheet({ isPresented, onIsPresentedChange, anchor, children }) {
  const close = () => onIsPresentedChange?.(false);
  return h(React.Fragment, null, anchor, isPresented ? h(Overlay, { place: "sheet", onClose: close }, children) : null);
}

export function Popover({ isPresented, onIsPresentedChange, children }) {
  const parts = React.Children.toArray(children);
  const content = parts.find((part) => part.type === Popover.Content);
  const close = () => onIsPresentedChange?.(false);
  return h(React.Fragment, null, parts.find((part) => part.type === Popover.Trigger), isPresented ? h(Overlay, { place: "popover", onClose: close }, content) : null);
}
Popover.Trigger = ({ children }) => children;
Popover.Content = ({ children }) => children;
