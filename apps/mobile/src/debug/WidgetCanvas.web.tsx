/**
 * Web harness only: a widget drawn from its own layout, the source the "widget" Babel plugin made of the layout function, which
 * the web stand-in of expo-widgets keeps (`web-shims/expo-widgets.js`). The source runs as in the widget extension, with the views
 * and modifiers as its globals; here they become react-native-web views: stacks as flex rows and columns with SwiftUI's default
 * spacing and alignment, `frame`'s sizes and its infinite ones as flex (a stack holding something that grows grows too), shapes
 * filling what they are given, and a line with `minimumScaleFactor` shrinking until it fits. It shows what a widget says and
 * where; SwiftUI's own sizing and SF Pro stay the simulator's (`modules/widget-preview`).
 */
import * as widgets from "expo-widgets";
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Text as RNText, View, type TextStyle, type ViewStyle } from "react-native";
import { RADIUS } from "../ui";
import type { WidgetCanvasProps } from "./WidgetCanvas";

interface Modifier {
  m: string;
  a: unknown[];
}
interface Node {
  type: string;
  props: { children?: unknown; modifiers?: Modifier[]; spacing?: number; alignment?: string; cornerRadius?: number };
}

const VIEWS = [
  "VStack",
  "HStack",
  "Link",
  "ZStack",
  "Text",
  "Spacer",
  "Rectangle",
  "RoundedRectangle",
  "Circle",
  "AccessoryWidgetBackground",
];
const MODIFIERS = [
  "accessibilityLabel",
  "background",
  "border",
  "clipShape",
  "containerBackground",
  "dynamicTypeSize",
  "font",
  "foregroundStyle",
  "frame",
  "layoutPriority",
  "lineLimit",
  "minimumScaleFactor",
  "monospacedDigit",
  "padding",
  "strikethrough",
  "widgetURL",
];
const SHAPES = new Set(["Rectangle", "RoundedRectangle", "Circle", "AccessoryWidgetBackground"]);

const jsx = (type: unknown, config: Node["props"]): Node => ({ type: String(type), props: config });
const SCOPE: Record<string, unknown> = {
  _jsx: jsx,
  _jsxs: jsx,
  _jsxDEV: jsx,
  _Fragment: "Fragment",
  ...Object.fromEntries(VIEWS.map((view) => [view, view])),
  ...Object.fromEntries(MODIFIERS.map((m) => [m, (...a: unknown[]): Modifier => ({ m, a })])),
  shapes: { roundedRectangle: (shape: { cornerRadius?: number }) => ({ radius: shape.cornerRadius ?? 0 }) },
};

type Layout = (props: unknown, environment: Record<string, unknown>) => unknown;

/** `name`'s layout, its source run with the stand-ins above as its globals; null where the app made none. */
function layoutOf(name: string): Layout | null {
  const source = (widgets as unknown as { widgetLayout?: (name: string) => string | null }).widgetLayout?.(name);
  if (!source) return null;
  return new Function(...Object.keys(SCOPE), `return (${source});`)(...Object.values(SCOPE)) as Layout;
}

const childrenOf = (value: unknown): (Node | string)[] =>
  Array.isArray(value)
    ? value.flatMap(childrenOf)
    : value === null || value === undefined || typeof value === "boolean"
      ? []
      : [typeof value === "object" ? (value as Node) : String(value)];

const argsOf = (node: Node, name: string): unknown[][] =>
  (node.props.modifiers ?? []).filter((m) => m?.m === name).map((m) => m.a);
const frames = (node: Node) =>
  argsOf(node, "frame").map((a) => (a[0] ?? {}) as Record<string, number | string | undefined>);

/**
 * Whether a view takes all the width (`h`) or height (`v`) it is offered, as SwiftUI sizes it, in a stack along `axis`: a shape
 * both ways, a spacer along its stack only, a stack where something in it does.
 */
function greedy(node: Node | string, axis: "row" | "column" | "z"): { h: boolean; v: boolean } {
  if (typeof node === "string") return { h: false, v: false };
  const linked = node.type === "Link" && childrenOf(node.props.children)[0];
  if (linked) return greedy(linked, axis);
  const set = frames(node);
  const fixed = { h: set.some((f) => typeof f.width === "number"), v: set.some((f) => typeof f.height === "number") };
  const open = { h: set.some((f) => f.maxWidth === Infinity), v: set.some((f) => f.maxHeight === Infinity) };
  let own = { h: false, v: false };
  if (SHAPES.has(node.type)) own = { h: true, v: true };
  else if (node.type === "Spacer") own = { h: axis === "row", v: axis === "column" };
  else if (node.type.endsWith("Stack")) {
    const inner = childrenOf(node.props.children).map((child) =>
      greedy(child, node.type === "HStack" ? "row" : node.type === "VStack" ? "column" : "z"),
    );
    own = { h: inner.some((g) => g.h), v: inner.some((g) => g.v) };
  }
  return { h: open.h || (own.h && !fixed.h), v: open.v || (own.v && !fixed.v) };
}

/** A frame's alignment as where its content sits: SwiftUI's default is the middle. */
function placed(alignment: unknown): ViewStyle {
  const a = typeof alignment === "string" ? alignment : "center";
  return {
    justifyContent: /^top/.test(a) ? "flex-start" : /^bottom/.test(a) ? "flex-end" : "center",
    alignItems: /leading/i.test(a) ? "flex-start" : /trailing/i.test(a) ? "flex-end" : "center",
  };
}

const WEIGHT: Record<string, TextStyle["fontWeight"]> = {
  regular: "400",
  medium: "500",
  semibold: "600",
  bold: "700",
  heavy: "800",
};

function colourOf(value: unknown, scheme: "light" | "dark"): string | undefined {
  if (typeof value === "string") return value;
  // `{ type: "hierarchical", style: "secondary" }`: iOS's secondary label colour.
  if (value && typeof value === "object") return scheme === "dark" ? "rgba(235,235,245,0.6)" : "rgba(60,60,67,0.6)";
  return undefined;
}

/** The view's own box: sizes, padding, fill, frame and clipping, and how it sits in a stack laid out along `axis`. */
function boxStyle(node: Node, axis: "row" | "column" | "z", scheme: "light" | "dark"): ViewStyle {
  const style: Record<string, unknown> = { minWidth: 0, minHeight: 0 };
  for (const f of frames(node)) {
    if (typeof f.width === "number") style.width = f.width;
    if (typeof f.height === "number") style.height = f.height;
    if (f.alignment !== undefined) Object.assign(style, placed(f.alignment));
  }
  for (const [p] of argsOf(node, "padding")) {
    const pad = (p ?? {}) as Record<string, number>;
    Object.assign(style, {
      paddingTop: pad.top ?? pad.vertical ?? pad.all,
      paddingBottom: pad.bottom ?? pad.vertical ?? pad.all,
      paddingLeft: pad.leading ?? pad.horizontal ?? pad.all,
      paddingRight: pad.trailing ?? pad.horizontal ?? pad.all,
    });
  }
  for (const [fill, shape] of argsOf(node, "background")) {
    style.backgroundColor = colourOf(fill, scheme);
    if (shape && typeof shape === "object") style.borderRadius = (shape as { radius: number }).radius;
  }
  for (const [stroke] of argsOf(node, "border")) {
    const { content, width } = stroke as { content: string; width: number };
    Object.assign(style, { borderColor: content, borderWidth: width });
  }
  for (const [, radius] of argsOf(node, "clipShape"))
    Object.assign(style, { borderRadius: radius, overflow: "hidden" });
  const grows = greedy(node, axis);
  const along = axis === "row" ? grows.h : grows.v;
  const across = axis === "row" ? grows.v : grows.h;
  if (axis === "z") Object.assign(style, { position: "absolute", top: 0, left: 0, right: 0, bottom: 0 });
  else {
    if (along) Object.assign(style, { flexGrow: 1, flexBasis: 0 });
    // A view is offered its stack's size and never takes more: text shrinks or ends instead.
    else Object.assign(style, axis === "row" ? { flexShrink: 1 } : { maxWidth: "100%" });
    if (across) style.alignSelf = "stretch";
  }
  return style as ViewStyle;
}

/**
 * A text that shrinks to fit its width, down to its `minimumScaleFactor`, as SwiftUI shrinks it: one line, or the lines the app set
 * it in (a title, `fit.ts`), each kept as it is.
 */
function Line({ style, least, children }: { style: TextStyle; least: number; children: string }) {
  const ref = useRef<HTMLElement | null>(null);
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    // Lines that end at their box (react-native-web's `numberOfLines` wraps a long word and clamps it instead).
    Object.assign(element.style, { whiteSpace: "pre", overflow: "hidden", textOverflow: "ellipsis" });
    // Widths come in whole pixels: shrink a little more each time until the line fits or reaches its least.
    if (scale <= least || element.scrollWidth <= element.clientWidth) return;
    setScale(Math.max(least, (scale * element.clientWidth) / element.scrollWidth - 0.01));
  }, [least, scale]);
  const size = (style.fontSize ?? 17) * scale;
  return (
    <RNText ref={ref as never} style={[style, { fontSize: size, maxWidth: "100%", flexShrink: 1, minWidth: 0 }]}>
      {children}
    </RNText>
  );
}

function draw(node: Node | string, key: number, axis: "row" | "column" | "z", scheme: "light" | "dark"): ReactNode {
  if (typeof node === "string") return null;
  // A link looks as what it holds.
  const linked = node.type === "Link" && childrenOf(node.props.children)[0];
  if (linked) return draw(linked, key, axis, scheme);
  const box = boxStyle(node, axis, scheme);
  const children = childrenOf(node.props.children);
  const [fg] = argsOf(node, "foregroundStyle").at(-1) ?? [];
  if (node.type === "Text") {
    const [font] = (argsOf(node, "font").at(-1) ?? [{}]) as [{ size?: number; weight?: string }];
    const size = font.size ?? 17;
    const text: TextStyle = {
      fontFamily: '-apple-system, "SF Pro Text", system-ui, sans-serif',
      fontSize: size,
      lineHeight: Math.round(size * 119) / 100,
      fontWeight: WEIGHT[font.weight ?? "regular"] ?? "400",
      color: colourOf(fg, scheme) ?? (scheme === "dark" ? "#fff" : "#000"),
      fontVariant: argsOf(node, "monospacedDigit").length ? ["tabular-nums"] : undefined,
      textDecorationLine: argsOf(node, "strikethrough").length ? "line-through" : undefined,
    };
    const least = Number(argsOf(node, "minimumScaleFactor").at(-1)?.[0] ?? 1);
    // What VoiceOver says in place of the text ("2 weitere Termine" for "+2"), as `.aria.txt` shows it.
    const [said] = (argsOf(node, "accessibilityLabel").at(-1) ?? []) as [string | undefined];
    return (
      <View key={key} role={said ? "img" : undefined} aria-label={said} style={[placed(undefined), box]}>
        <Line style={text} least={least}>
          {children.filter((c): c is string => typeof c === "string").join("")}
        </Line>
      </View>
    );
  }
  if (SHAPES.has(node.type)) {
    const round = node.type === "Circle" ? RADIUS.pill : (node.props.cornerRadius ?? 0);
    const fill = node.type === "AccessoryWidgetBackground" ? "rgba(255,255,255,0.2)" : colourOf(fg, scheme);
    return <View key={key} style={[box, { backgroundColor: fill, borderRadius: round }]} />;
  }
  const direction = node.type === "HStack" ? "row" : node.type === "ZStack" ? "z" : "column";
  const align = node.props.alignment;
  const stack: ViewStyle =
    direction === "z"
      ? { position: box.position ?? "relative", ...placed(align) }
      : {
          flexDirection: direction,
          gap: node.type === "Spacer" ? 0 : (node.props.spacing ?? 8),
          ...(frames(node).some((f) => f.alignment !== undefined) ? {} : { justifyContent: "center" }),
          alignItems:
            align === "leading" || align === "top"
              ? "flex-start"
              : align === "trailing" || align === "bottom"
                ? "flex-end"
                : "center",
        };
  return (
    <View key={key} style={[stack, box]}>
      {children.map((child, i) => draw(child, i, direction, scheme))}
    </View>
  );
}

/** The widget at the preview's size, inside the content margin iOS keeps on the home screen (none on the lock screen). */
export function WidgetCanvasWeb({ name, family, scheme, props }: WidgetCanvasProps) {
  const tree = useMemo(() => {
    const layout = layoutOf(name);
    return layout
      ? layout(props, {
          widgetFamily: family,
          colorScheme: scheme,
          showsWidgetContainerBackground: !family.startsWith("accessory"),
        })
      : null;
  }, [name, family, scheme, props]);
  const root = tree && typeof tree === "object" ? (tree as Node) : null;
  return (
    <View style={{ flex: 1, padding: family.startsWith("accessory") ? 0 : 16 }}>
      {root ? draw(root, 0, "column", scheme) : null}
    </View>
  );
}

export const WidgetCanvas = WidgetCanvasWeb;
