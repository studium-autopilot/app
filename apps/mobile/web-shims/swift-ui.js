/**
 * Web harness only (metro.config.mjs): `@expo/ui/swift-ui` needs a native view manager and throws on web at import. Each SwiftUI
 * view the app uses becomes a plain react-native-web stand-in that keeps its text, labels and taps: stacks as flex rows and
 * columns (with their `frame` sizes, `padding` and a plain `background` colour, so a menu's 44 pt trigger has its real tap
 * target), Button as a pressable named by its `accessibilityLabel`, Image as the symbol `expo-symbols.js` draws, centred in its
 * `frame` (≡'s 50 pt circle) and on its circle's colour, Picker as a list of options (a menu's rows, the chosen one ticked), Menu
 * as a card at its trigger in the app's colours, Popover and BottomSheet as an overlay (`swift-ui-overlay.js`), and Text at its `font`'s text style and
 * weight, growing with the run's text size as SwiftUI's does. A `background` with a shape takes the shape's corner, and the
 * popover and the sheet the system's corners (`SYSTEM_RADIUS`), so a highlight inside them shows how its curve meets theirs. The traits `isSelected` (a pressed button) and `isHeader` (a
 * heading) reach the accessibility tree. Text takes its `frame` and `padding`, a Divider its padding, as SwiftUI sizes them (the ≡
 * list's label and divider, so its rows end where the native ones do), and a word wider than its line breaks inside it as
 * SwiftUI's does; `onGeometryChange` reports the stand-in's frame. Layout and look are not SwiftUI's otherwise. A view missing here is undefined and fails the page
 * loudly: add a stand-in.
 */
import React from "react";
import { SymbolView } from "./expo-symbols.js";
import { createPortal } from "react-dom";
import { Pressable, ScrollView as RNScrollView, Text as RNText, View } from "react-native";
import { concentric, RADIUS } from "../src/ui/tokens";
import { useTheme } from "../src/ui/tokens/useTheme";
import { MENU_INSET, menuPlace } from "./menuPlace.js";
import { openMenus } from "./overlayKeys.js";
import { Scheme, SURFACE } from "./swift-ui-overlay.js";

export { BottomSheet, Popover } from "./swift-ui-overlay.js";

const h = React.createElement;
const modifier = (modifiers, name) => (modifiers ?? []).find((m) => m?.modifier === name)?.args?.[0];

const traits = (modifiers) => modifier(modifiers, "accessibilityAddTraits");
/** `onGeometryChange` as `onLayout`: the stand-in's laid-out size (its place relative to its parent, not the window). */
function geometryOf(modifiers) {
  const report = modifier(modifiers, "onGeometryChange");
  return report ? (event) => report(event.nativeEvent.layout) : undefined;
}
/** SwiftUI's `frame` alignment as a column's: where the content sits up and down. */
const VERTICAL = { top: "flex-start", topLeading: "flex-start", topTrailing: "flex-start", bottom: "flex-end", bottomLeading: "flex-end", bottomTrailing: "flex-end" };
/** Per sizing modifier: its argument's keys → the style property each sets. */
const SIZING = {
  frame: Object.fromEntries(["width", "height", "minWidth", "minHeight", "maxWidth", "maxHeight"].map((key) => [key, key])),
  padding: {
    all: "padding",
    horizontal: "paddingHorizontal",
    vertical: "paddingVertical",
    top: "paddingTop",
    bottom: "paddingBottom",
    leading: "paddingLeft",
    trailing: "paddingRight",
  },
};

/** A `shapes.*` value as a corner: a rounded rectangle's radius, round for a capsule or circle. */
function cornerOf(shape) {
  if (shape?.modifier === "shape.roundedRectangle") return { borderRadius: shape.args?.[0]?.cornerRadius ?? 0 };
  if (shape?.modifier === "shape.capsule" || shape?.modifier === "shape.circle") return { borderRadius: RADIUS.pill };
  return {};
}

/**
 * The modifiers that size a stack: `frame`'s finite sizes, `padding`, and `background` when it is a plain colour; with `only`, that
 * one alone.
 */
function frameStyle(modifiers, only) {
  const style = {};
  for (const entry of modifiers ?? []) {
    const name = entry?.modifier;
    const value = entry?.args?.[0];
    if (only && name !== only) continue;
    for (const [key, property] of Object.entries(SIZING[name] ?? {})) {
      if (Number.isFinite(value?.[key])) style[property] = value[key];
    }
    // `frame(maxWidth: .infinity)` and its height: as wide or as tall as the room (the ≡ panel's glass, at every height it moves
    // through).
    if (name === "frame" && value?.maxWidth === Infinity) style.alignSelf = "stretch";
    if (name === "frame" && value?.maxHeight === Infinity) style.flexGrow = 1;
    if (name === "background" && typeof value === "string") Object.assign(style, { backgroundColor: value, ...cornerOf(entry.args[1]) });
  }
  return style;
}

/** The direction of the stack a view lies in, null outside any. */
const Axis = React.createContext(null);

const stack = (direction) =>
  function Stack({ children, style, spacing, modifiers }) {
    const surface = surfaceOf(modifiers, React.useContext(Scheme));
    // Shrinks to the room it has, so its text wraps as SwiftUI's does instead of running past the row; with a Spacer in it
    // (or in a stack in it) it takes the width a row offers, as SwiftUI's does, so the Spacer pushes what follows it to the
    // end (a `MenuRow`'s choice at the row's right edge, as `SettingRow` has its state). In a column it is stretched already.
    const grows = React.useContext(Axis) === "row" && holdsSpacer(children);
    const layout = { flexDirection: direction, gap: spacing ?? 0, alignItems: direction === "row" ? "center" : "stretch", flexShrink: 1, flexGrow: grows ? 1 : 0 };
    return h(View, { style: [layout, frameStyle(modifiers), surface, style] }, h(Axis.Provider, { value: direction }, children));
  };

/** Whether a Spacer lies among `children`, through fragments and nested stacks. */
function holdsSpacer(children) {
  return React.Children.toArray(children).some(
    (child) =>
      React.isValidElement(child) &&
      (child.type === Spacer || ((child.type === React.Fragment || child.type === HStack || child.type === VStack) && holdsSpacer(child.props.children))),
  );
}

/** A glass or material surface (`glassEffect`, a material `background`) as its tint or the system's surface, in its shape. */
function surfaceOf(modifiers, scheme) {
  const glass = modifier(modifiers, "glassEffect");
  const backing = (modifiers ?? []).find((m) => m?.modifier === "background" && m.args?.[0]?.type === "material")?.args;
  const material = SURFACE[scheme ?? "light"];
  if (glass) return { backgroundColor: glass.glass?.tint ?? material, borderRadius: glass.cornerRadius ?? 0, overflow: "hidden" };
  return backing ? { backgroundColor: material, overflow: "hidden", ...cornerOf(backing[1]) } : null;
}

export const HStack = stack("row");
export const VStack = stack("column");
const Column = stack("column");
/** With `presentationDetents` (a sheet's content) it is as tall as its one detent and scrolls inside, as iOS shows the sheet. */
export const Group = (props) => {
  const detent = modifier(props.modifiers, "presentationDetents")?.[0]?.height;
  return h(Column, { ...props, style: [props.style, detent ? { height: detent, overflowY: "auto" } : null] });
};

export const Host = ({ children, style, colorScheme }) => h(Scheme.Provider, { value: colorScheme }, h(View, { style }, children));
export const Spacer = () => h(View, { style: { flex: 1 } });
/**
 * A 1 pt line inside its padding, as SwiftUI draws a Divider in a stack (17 pt with the ≡ list's 8 pt above and below), in the
 * app's line colour (a fixed grey stood out on the dark sheet).
 */
export const Divider = ({ modifiers }) => {
  const { colors } = useTheme();
  return h(View, { style: frameStyle(modifiers), onLayout: geometryOf(modifiers) }, h(View, { style: { height: 1, backgroundColor: colors.border } }));
};
/**
 * With `glassEffect` or a material `background` in a shape it fills the room it has, on the glass's tint or the system's surface
 * standing in for the material (web takes the material, as iOS before 26 does), its content clipped to the shape (≡'s panel on
 * an iPad). Its `padding` lies outside what scrolls, as SwiftUI pads a scroll view (the ≡ sheet's room above its list).
 */
export const ScrollView = ({ children, modifiers }) => {
  const surface = surfaceOf(modifiers, React.useContext(Scheme));
  const scroll = h(RNScrollView, { style: [frameStyle(modifiers, "frame"), surface && { flex: 1, ...surface }] }, children);
  const inset = frameStyle(modifiers, "padding");
  return Object.keys(inset).length > 0 ? h(View, { style: [{ flex: 1, minHeight: 0 }, inset] }, scroll) : scroll;
};

/** SwiftUI's text styles at the default size (points) and the weights `font` names; SwiftUI grows them without a cap. */
const TEXT_STYLES = { largeTitle: 34, title: 28, title2: 22, title3: 20, headline: 17, body: 17, callout: 16, subheadline: 15, footnote: 13, caption: 12, caption2: 11 };
const WEIGHTS = { regular: "400", medium: "500", semibold: "600", bold: "700" };

export const Text = ({ children, modifiers }) => {
  const type = modifier(modifiers, "font");
  const text = h(
    RNText,
    {
      role: traits(modifiers)?.includes("isHeader") ? "heading" : undefined,
      // Shrinks below its width in a stack and wraps, as SwiftUI's text does where a line has no room; a word wider than the
      // line breaks inside it, as SwiftUI breaks it, instead of running past the edge.
      style: { color: modifier(modifiers, "foregroundStyle"), fontSize: TEXT_STYLES[type?.textStyle ?? "body"] ?? 17, fontWeight: WEIGHTS[type?.weight], flexShrink: 1, overflowWrap: "anywhere" },
    },
    children,
  );
  const box = frameStyle(modifiers);
  const sized = Object.keys(box).length > 0 || modifier(modifiers, "onGeometryChange");
  if (!sized) return text;
  const place = VERTICAL[modifier(modifiers, "frame")?.alignment] ?? "center";
  return h(View, { style: [{ flexShrink: 1, justifyContent: place }, box], onLayout: geometryOf(modifiers) }, text);
};

/**
 * A symbol through the app's own stand-in (`expo-symbols.js`), on its `frame` and on a `background` circle where it has one, with
 * its `padding` outside both, as SwiftUI applies them in that order (a `MenuRow`'s disc keeps its gap to the title).
 */
export const Image = ({ systemName, size = 17, color, modifiers }) => {
  const backing = (modifiers ?? []).find((m) => m?.modifier === "background")?.args;
  const round = typeof backing?.[0] === "string" && backing[1]?.modifier === "shape.circle";
  const disc = round ? { backgroundColor: backing[0], borderRadius: 999 } : null;
  const symbol = h(
    View,
    { "aria-hidden": true, style: [{ width: size + 4, alignItems: "center", justifyContent: "center" }, frameStyle(modifiers, "frame"), disc] },
    h(SymbolView, { name: systemName, size, tintColor: color }),
  );
  const inset = frameStyle(modifiers, "padding");
  return Object.keys(inset).length > 0 ? h(View, { "aria-hidden": true, style: inset }, symbol) : symbol;
};

export const RoundedRectangle = ({ cornerRadius = 3, modifiers }) =>
  h(View, { style: [{ width: 12, height: 12, borderRadius: cornerRadius, backgroundColor: modifier(modifiers, "foregroundStyle") }, frameStyle(modifiers, "frame")] });

// A folding row's value ("ausgeklappt" / "eingeklappt", as VoiceOver reads it) as the web's expanded state, so a run can check it.
const EXPANDED = { ausgeklappt: true, eingeklappt: false };

export const Button = ({ children, label, onPress, modifiers }) =>
  h(
    Pressable,
    {
      onPress,
      role: "button",
      "aria-label": modifier(modifiers, "accessibilityLabel") ?? label,
      "aria-pressed": traits(modifiers)?.includes("isSelected"),
      "aria-expanded": EXPANDED[modifier(modifiers, "accessibilityValue")],
      onLayout: geometryOf(modifiers),
    },
    children ?? h(RNText, null, label),
  );

/** Closes the surrounding Menu, so picking an option closes it as on iOS. */
const CloseMenu = React.createContext(() => undefined);

/** The layer a menu is in: the sheet (react-native-web's `Modal`) or overlay around it, else the page. */
const layerOf = (node) => node?.closest?.("[aria-modal=true], [role=dialog]") ?? globalThis.document.body;

/**
 * A menu sits in a page or a sheet, under ≡ and the later lines of its layer; its open list goes to the end of that layer, above
 * them, as the native list opens above whatever the menu is in. It opens as a card at its trigger in the app's colours, as a
 * pull-down menu does on iOS and Windows; a click beside it or Escape closes it.
 */
export function Menu({ label, children }) {
  const anchor = React.useRef(null);
  const [open, setOpen] = React.useState(null);
  const close = React.useCallback(() => setOpen(null), []);
  const toggle = () => {
    if (open) return close();
    // Not laid out yet (a tap during the first frame): nothing to place the list at.
    const node = anchor.current;
    if (!node?.getBoundingClientRect) return undefined;
    setOpen({ layer: layerOf(node), place: menuPlace(node.getBoundingClientRect(), { width: globalThis.innerWidth, height: globalThis.innerHeight }) });
  };
  React.useEffect(() => {
    if (!open) return undefined;
    // An overlay the menu is in leaves Escape to it (`overlayKeys.js`).
    openMenus.count += 1;
    // Escape closes the menu alone: caught before react-native-web's Modal hears it (it closes a sheet on the key's release).
    const key = (event) => {
      if (event.key !== "Escape") return;
      event.stopImmediatePropagation();
      event.preventDefault();
      if (event.type === "keyup") close();
    };
    globalThis.addEventListener("keydown", key, true);
    globalThis.addEventListener("keyup", key, true);
    globalThis.addEventListener("resize", close);
    return () => {
      openMenus.count -= 1;
      globalThis.removeEventListener("keydown", key, true);
      globalThis.removeEventListener("keyup", key, true);
      globalThis.removeEventListener("resize", close);
    };
  }, [open, close]);
  const list = open ? h(MenuList, { place: open.place, onClose: close }, h(CloseMenu.Provider, { value: close }, children)) : null;
  return h(View, { ref: anchor },
    h(Pressable, { role: "button", "aria-expanded": Boolean(open), "aria-haspopup": "listbox", onPress: toggle }, label),
    list ? createPortal(list, open.layer) : null);
}

function MenuList({ place, onClose, children }) {
  const { colors } = useTheme();
  return h(React.Fragment, null,
    h(Pressable, { accessible: false, onPress: onClose, style: { position: "fixed", top: 0, right: 0, bottom: 0, left: 0, zIndex: 1000, cursor: "default" } }),
    h(View, {
      // Modal while open (a click beside it only closes it): the page's own keys step aside for it.
      role: "dialog",
      "aria-modal": true,
      style: [{ position: "fixed", zIndex: 1001, padding: MENU_INSET, overflowY: "auto", borderRadius: RADIUS.card, borderWidth: 1 },
        { backgroundColor: colors.card, borderColor: colors.border, boxShadow: "0 8px 28px rgba(0,0,0,.18), 0 1px 3px rgba(0,0,0,.10)" }, place],
    }, children));
}

/** A row's highlight inside the menu's card, its corner following the card's. */
const OPTION_RADIUS = concentric(RADIUS.card, MENU_INSET);

/** The choices as the menu's rows: the chosen one ticked, the one under the pointer or pressed on a soft fill, in the app's text. */
export function Picker({ children, selection, onSelectionChange }) {
  const close = React.useContext(CloseMenu);
  const { colors } = useTheme();
  return h(View, { role: "listbox" }, React.Children.map(children, (child) => {
    // A `false` or `null` among the options (a condition in JSX) is no row.
    if (!React.isValidElement(child)) return null;
    const tag = modifier(child.props.modifiers, "tag");
    const chosen = tag === selection;
    const choose = () => {
      onSelectionChange?.(tag);
      close();
    };
    // The caller's own colour wins (`modifier` takes the first): the app's text colour is only the fallback after it.
    const text = React.cloneElement(child, { modifiers: [...(child.props.modifiers ?? []), { modifier: "foregroundStyle", args: [colors.text] }] });
    const tick = h(View, { style: { width: 18, alignItems: "center" } }, chosen ? h(SymbolView, { name: "checkmark", size: 14, tintColor: colors.text }) : null);
    return h(Pressable, {
      role: "option",
      "aria-selected": chosen,
      onPress: choose,
      style: ({ hovered, pressed }) => [
        { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 7, paddingLeft: 8, paddingRight: 16, borderRadius: OPTION_RADIUS },
        hovered || pressed ? { backgroundColor: colors.surface2 } : null,
      ],
    }, tick, text);
  }));
}
