/**
 * Web harness only (metro.config.mjs): `react-native` in web bundles. It is react-native-web, plus stand-ins for the iOS calls
 * that react-native-web leaves empty or lacks, so a run sees and taps what the app asks and records where it would leave:
 * - `Alert.alert`, `Alert.prompt`: a dialog (`alertdialog`) with the title, the message, for a prompt a text field, and a button
 *   per choice that closes it and runs its handler (with the field's text).
 * - `ActionSheetIOS.showActionSheetWithOptions`: the options as buttons in a sheet (`dialog`); a tap closes it and calls back with
 *   the option's index.
 *   With the Windows app's screens (`desktopScreens`), not only in the harness, these three are the app's own dialogs that Android
 *   draws (`src/ui/chrome/DialogHost`): the app's colours, type and dark look, not a stand-in.
 * - `Linking.openURL`, `Linking.openSettings`: nothing opens; the harness log gets `opened: <url>` (`app-settings:` for the
 *   settings, the URL iOS opens them with). Inside the Windows app `openURL` is react-native-web's, which the main process turns
 *   into the student's browser (`openUrl.js`).
 * - `Pressable`: its `accessibilityState`, which react-native-web drops, as ARIA states, so the accessibility tree shows a ticked
 *   checkbox, the selected tab or option, a pressed (selected) button, an expanded row.
 * - `TextInput`: `onEndEditing`, which react-native-web never calls, runs when the field loses focus (a tap elsewhere, or Return
 *   in a one-line field, which blurs it), before `onBlur`, as iOS runs both when editing ends.
 * - `AccessibilityInfo.sendAccessibilityEvent(node, "focus")`, which react-native-web lacks: the element takes the focus, as
 *   VoiceOver moves to it (≡'s panel on an iPad). `announceForAccessibility(text)`: a hidden live region a screen reader reads
 *   (`announce.js`); in the harness's debug export the log also gets `announced: <text>`, after a pull `(<s> s after the pull)`.
 * - `RefreshControl`, which react-native-web draws as nothing: while `refreshing` a 60 px band above the page, the page's scroll
 *   view padded by it and a spinner in its tint (clear: none) in its middle, as UIRefreshControl holds it open, so what the page
 *   draws above its content (`Screen`'s cross) shows there. In the debug export only (EXPO_PUBLIC_SA_DEBUG=1, as `web-export.mjs`
 *   builds it), `globalThis.__saPull()` pulls the topmost visible page (`web-shot.mjs --pull`); no gesture pulls on web.
 * - `Switch`: react-native-web's, with a white thumb in both states (its own turns Material's teal when on, a colour the app
 *   never uses) and as tall as iOS's beside a row's title (its own is 20 px high, and twice as wide as high); the caller's track
 *   colours stay.
 * - Dynamic Type (`?saFontScale=`, `web-shot.mjs --text-scale`): `useWindowDimensions` reports that `fontScale`, and `Text` grows
 *   its own `fontSize` and `lineHeight` by it up to its `maxFontSizeMultiplier`, as iOS grows a label; react-native-web keeps 1.
 * Babel's react-native-web plugin turns `import { Alert } from "react-native"` into react-native-web's own file for it, so
 * `AccessibilityInfo.js`, `Alert.js`, `Linking.js`, `Pressable.js`, `RefreshControl.js`, `Switch.js`, `Text.js`, `TextInput.js` and `useWindowDimensions.js` here stand in for those files;
 * the modules in this folder get the originals. The dialogs are plain DOM over the page, outside React, as the native ones are
 * outside the app's views. Look is not iOS's.
 */
import React from "react";
import WebAccessibilityInfo from "react-native-web/dist/exports/AccessibilityInfo";
import WebActivityIndicator from "react-native-web/dist/exports/ActivityIndicator";
import Alert from "react-native-web/dist/exports/Alert";
import Linking from "react-native-web/dist/exports/Linking";
import WebPressable from "react-native-web/dist/exports/Pressable";
import StyleSheet from "react-native-web/dist/exports/StyleSheet";
import WebSwitch from "react-native-web/dist/exports/Switch";
import WebText from "react-native-web/dist/exports/Text";
import WebTextInput from "react-native-web/dist/exports/TextInput";
import webWindowDimensions from "react-native-web/dist/exports/useWindowDimensions";
import WebView from "react-native-web/dist/exports/View";
import { FitText } from "./fitText.js";
import { harnessLog, harnessOn } from "../../src/debug/harnessLog.web";
import { desktopScreens } from "../../src/native/desktopPlatform";
import { insideDesktopApp } from "../../src/native/desktopPlatform.web";
import { alertModel, promptModel, sheetModel } from "../../src/ui/chrome/dialogModel";
import { showDialog } from "../../src/ui/chrome/dialogQueue";
import { announce } from "./announce.js";
import { openUrlOf } from "./openUrl.js";

export * from "react-native-web/dist/index";

const { document } = globalThis;
const BACKDROP =
  "position:fixed;inset:0;z-index:2147483647;display:flex;justify-content:center;background:rgba(0,0,0,.3);";
const BOX =
  "display:flex;flex-direction:column;gap:8px;padding:16px;background:#fff;color:#000;font:15px system-ui,sans-serif;";
const BUTTON_STYLE = { cancel: "font-weight:600;", destructive: "color:#d70015;" };

function element(tag, css, text) {
  const node = document.createElement(tag);
  node.style.cssText = css;
  if (text) node.textContent = text;
  return node;
}

/**
 * One dialog over the page: title, message, an optional text field, then the buttons; each closes it before its handler. Escape
 * answers with the cancel button, or the lone one, as the Windows app's own dialogs do; with neither it stays.
 */
function present(role, { title, message, field, buttons, sheet }) {
  const backdrop = element("div", BACKDROP + (sheet ? "align-items:flex-end;" : "align-items:center;"));
  backdrop.setAttribute("role", role);
  backdrop.setAttribute("aria-modal", "true");
  if (title) backdrop.setAttribute("aria-label", title);
  const box = element(
    "div",
    BOX + (sheet ? "width:100%;max-width:500px;border-radius:14px 14px 0 0;" : "width:270px;border-radius:14px;"),
  );
  if (title) box.append(element("div", "font-weight:600;text-align:center;", title));
  if (message) box.append(element("div", "text-align:center;", message));
  const input = field ? element("input", "font:inherit;padding:6px;") : null;
  if (input) {
    input.type = field.secure ? "password" : "text";
    input.value = field.value ?? "";
    input.setAttribute("aria-label", title ?? "");
    box.append(input);
  }
  const close = () => {
    backdrop.remove();
    document.removeEventListener("keydown", escape, true);
  };
  const answer = buttons.find((button) => button.style === "cancel") ?? (buttons.length === 1 ? buttons[0] : null);
  function escape(event) {
    // Only the topmost of the stand-ins answers, as one Escape closes one dialog.
    const shown = document.querySelectorAll("body > [aria-modal=true]");
    if (event.key !== "Escape" || !answer || shown[shown.length - 1] !== backdrop) return;
    event.stopImmediatePropagation();
    close();
    answer.run?.(input?.value);
  }
  document.addEventListener("keydown", escape, true);
  for (const { text, style, disabled, run } of buttons) {
    const button = element(
      "button",
      `font:inherit;padding:10px;border:0;background:none;color:#007aff;${BUTTON_STYLE[style] ?? ""}`,
      text,
    );
    button.type = "button";
    button.disabled = Boolean(disabled);
    button.addEventListener("click", () => {
      close();
      run?.(input?.value);
    });
    box.append(button);
  }
  backdrop.append(box);
  document.body.append(backdrop);
}

const choices = (buttons) =>
  (buttons?.length ? buttons : [{ text: "OK" }]).map((button) => ({
    text: button.text ?? "OK",
    style: button.style,
    run: button.onPress,
  }));

Alert.alert = (title, message, buttons) => {
  if (desktopScreens()) return showDialog({ kind: "prompt", prompt: alertModel(title, message, buttons) });
  present("alertdialog", { title, message, buttons: choices(buttons) });
};

Alert.prompt = (title, message, callbackOrButtons, type = "plain-text", defaultValue) => {
  const buttons =
    typeof callbackOrButtons === "function"
      ? [
          { text: "Abbrechen", style: "cancel" },
          { text: "OK", onPress: callbackOrButtons },
        ]
      : callbackOrButtons?.length
        ? callbackOrButtons
        : [{ text: "OK" }];
  if (desktopScreens()) {
    const model =
      type === "default"
        ? alertModel(title, message, buttons)
        : promptModel(title, message, buttons, type, defaultValue);
    return showDialog({ kind: "prompt", prompt: model });
  }
  const field = type === "default" ? null : { secure: type === "secure-text", value: defaultValue };
  present("alertdialog", { title, message, field, buttons: choices(buttons) });
};

export const ActionSheetIOS = {
  showActionSheetWithOptions(sheet, callback) {
    if (desktopScreens()) {
      const choose = (index) =>
        (index ?? sheet.cancelButtonIndex) !== undefined && callback(index ?? sheet.cancelButtonIndex);
      return showDialog({ kind: "sheet", sheet: sheetModel(sheet), choose });
    }
    const { options, title, message, cancelButtonIndex, destructiveButtonIndex, disabledButtonIndices } = sheet;
    const destructive = [destructiveButtonIndex].flat();
    const buttons = options.map((text, index) => ({
      text,
      style: index === cancelButtonIndex ? "cancel" : destructive.includes(index) ? "destructive" : undefined,
      disabled: disabledButtonIndices?.includes(index),
      run: () => callback(index),
    }));
    present("dialog", { title, message, buttons, sheet: true });
  },
};

const webOpenUrl = Linking.openURL.bind(Linking);
Linking.openURL = openUrlOf({ insideDesktopApp, open: (url) => webOpenUrl(url), log: harnessLog });
Linking.openSettings = async () => harnessLog("opened: app-settings:");

/** ARIA has no "selected" for a button: a selected button or row is pressed, a selected radio checked. */
const SELECTED = {
  tab: "aria-selected",
  option: "aria-selected",
  row: "aria-selected",
  gridcell: "aria-selected",
  radio: "aria-checked",
};

function ariaOf(state, role) {
  if (!state) return null;
  const aria = {};
  if (state.checked !== undefined) aria["aria-checked"] = state.checked;
  if (state.selected !== undefined) aria[SELECTED[role] ?? "aria-pressed"] = state.selected;
  if (state.expanded !== undefined) aria["aria-expanded"] = state.expanded;
  if (state.disabled) aria["aria-disabled"] = true;
  if (state.busy) aria["aria-busy"] = true;
  return aria;
}

export const Pressable = React.forwardRef(function Pressable({ accessibilityState, ...props }, ref) {
  return React.createElement(WebPressable, {
    ...ariaOf(accessibilityState, props.role ?? props.accessibilityRole),
    ...props,
    ref,
  });
});

/** The thumb's colour in both states, unless the caller names one (React Native's `thumbColor` is for both). */
const THUMB = "#ffffff";
const SWITCH_SIZE = { height: 26, width: 44 };

/** A disabled switch keeps react-native-web's grey thumb, which says it can't be switched. */
export const Switch = React.forwardRef(function Switch({ style, thumbColor, activeThumbColor, ...props }, ref) {
  const thumb = thumbColor ?? (props.disabled ? undefined : THUMB);
  return React.createElement(WebSwitch, {
    ...props,
    thumbColor: thumb,
    activeThumbColor: activeThumbColor ?? thumb,
    style: [SWITCH_SIZE, style],
    ref,
  });
});

/** react-native-web's blur event already carries the field's text as `nativeEvent.text`, as iOS's end-editing event does. */
export const TextInput = React.forwardRef(function TextInput({ onEndEditing, onBlur, ...props }, ref) {
  const blur = (event) => {
    onEndEditing?.(event);
    onBlur?.(event);
  };
  return React.createElement(WebTextInput, { ...props, onBlur: onEndEditing ? blur : onBlur, ref });
});
TextInput.State = WebTextInput.State;

/** The text size the run asks for (`?saFontScale=1.35`): iOS's Dynamic Type factor for body text; 1 without it. */
export const FONT_SCALE = (() => {
  const scale = Number(new globalThis.URLSearchParams(globalThis.location?.search ?? "").get("saFontScale"));
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
})();

export function useWindowDimensions() {
  const window = webWindowDimensions();
  return FONT_SCALE === 1 ? window : { ...window, fontScale: FONT_SCALE };
}

/**
 * A text that sets its own size grows by the run's `FONT_SCALE`, at most by its `maxFontSizeMultiplier` (none: no limit), as
 * iOS draws it; a nested text without a size of its own inherits the grown one. A symbol's glyph (`expo-symbols` draws it as text
 * in its Material font) keeps its size, as an SF Symbol of a given size does. A line that `adjustsFontSizeToFit` shrinks to fit
 * (`fitText.js`).
 */
export const Text = React.forwardRef(function Text(
  { style, maxFontSizeMultiplier, allowFontScaling = true, adjustsFontSizeToFit, minimumFontScale, ...props },
  ref,
) {
  const fits = adjustsFontSizeToFit === true && props.numberOfLines === 1;
  const flat = (FONT_SCALE === 1 || !allowFontScaling) && !fits ? null : StyleSheet.flatten(style);
  const symbol = typeof flat?.fontFamily === "string" && flat.fontFamily.startsWith("MaterialSymbols");
  if (!flat || symbol || (flat.fontSize === undefined && flat.lineHeight === undefined))
    return React.createElement(WebText, { ...props, style, ref });
  const scale = allowFontScaling
    ? Math.min(FONT_SCALE, maxFontSizeMultiplier > 0 ? maxFontSizeMultiplier : Infinity)
    : 1;
  const grown = {
    ...flat,
    ...(typeof flat.fontSize === "number" ? { fontSize: flat.fontSize * scale } : null),
    ...(typeof flat.lineHeight === "number" ? { lineHeight: flat.lineHeight * scale } : null),
  };
  return React.createElement(fits ? FitText : WebText, {
    ...props,
    ...(fits ? { minimumFontScale } : null),
    style: grown,
    ref,
  });
});

/** When `__saPull` last pulled, on the app's clock (which runs on with real time after `--clock`). */
let pulledAt = null;

export const AccessibilityInfo = {
  ...WebAccessibilityInfo,
  sendAccessibilityEvent(node, type) {
    if (type !== "focus" || !node?.focus) return;
    if (!node.hasAttribute?.("tabindex")) node.setAttribute?.("tabindex", "-1");
    node.focus({ preventScroll: true });
  },
  announceForAccessibility: (text) => {
    announce(text);
    harnessLog(
      `announced: ${text}${pulledAt === null ? "" : ` (${((Date.now() - pulledAt) / 1000).toFixed(1)} s after the pull)`}`,
    );
  },
};

/** UIRefreshControl's band while it refreshes (`apps/mobile/src/ui/chrome/pullPhase.ts`, PULL_BAND). */
const PULL_BAND = 60;
const pulls = new Set();

/**
 * The topmost visible page's pull (the last one mounted that shows): its `onRefresh`, as a finger's pull. False: none. The debug
 * export's only: a release page (the Windows app) offers no handle to its pages.
 */
function pullTopmost() {
  const shown = [...pulls].filter(({ node }) => {
    const element = node();
    return (
      element?.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) &&
      element.getClientRects().length > 0
    );
  });
  const top = shown.at(-1);
  if (!top) return false;
  pulledAt = Date.now();
  top.pull();
  return true;
}
if (harnessOn()) globalThis.__saPull = pullTopmost;

export function RefreshControl({ refreshing, onRefresh, tintColor, style, children, ...rest }) {
  const ref = React.useRef(null);
  const latest = React.useRef(onRefresh);
  latest.current = onRefresh;
  React.useEffect(() => {
    const entry = { node: () => ref.current, pull: () => latest.current?.() };
    pulls.add(entry);
    return () => void pulls.delete(entry);
  }, []);
  const scroll = React.Children.only(children);
  const band = refreshing
    ? React.createElement(
        WebView,
        { pointerEvents: "none", style: shimStyles.band },
        React.createElement(WebActivityIndicator, { color: tintColor }),
      )
    : null;
  return React.createElement(
    WebView,
    { ...rest, ref, style: [style, shimStyles.frame] },
    React.cloneElement(scroll, { style: [scroll.props.style, refreshing ? shimStyles.open : null] }),
    band,
  );
}

const shimStyles = StyleSheet.create({
  frame: { overflowX: "hidden", overflowY: "hidden" },
  open: { paddingTop: PULL_BAND },
  band: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: PULL_BAND,
    alignItems: "center",
    justifyContent: "center",
  },
});

export { Alert, Linking };
