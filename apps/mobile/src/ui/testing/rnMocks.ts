/**
 * Mock host primitives and environment state for Node `src/ui/` component tests.
 * Kept separate from `renderUi.tsx` so `vi.mock("react-native", ...)` factories can import this module without pulling in
 * `react-native` transitively.
 */
import { createContext, createElement, Fragment, useContext, type ReactNode } from "react";
import type { Scheme } from "../tokens/palette";

export interface UiNode {
  type: string;
  props: Record<string, unknown>;
  style: Record<string, unknown>;
  children: Array<UiNode | string>;
}

export const testEnv = {
  scheme: "light" as Scheme,
  width: 393,
  height: 852,
  fontScale: 1,
  os: "ios" as "ios" | "android" | "web",
  pushed: [] as string[],
  replaced: [] as string[],
  backed: 0,
  haptics: 0,
  announced: [] as string[],
  /** The parameters of the route the page is on. */
  params: {} as Record<string, string>,
};

export const capture = {
  stack: [] as UiNode[],
  roots: [] as UiNode[],
};

export function flattenStyle(input: unknown): Record<string, unknown> {
  if (!input) return {};
  if (Array.isArray(input)) {
    return input.reduce<Record<string, unknown>>((acc, item) => ({ ...acc, ...flattenStyle(item) }), {});
  }
  if (typeof input === "object") return { ...(input as Record<string, unknown>) };
  return {};
}

function TextLeaf({ text }: { text: string }) {
  const parent = capture.stack[capture.stack.length - 1];
  if (parent) parent.children.push(text);
  return null;
}

function wrapChildren(value: ReactNode): ReactNode {
  if (typeof value === "string" || typeof value === "number") {
    return createElement(TextLeaf, { text: String(value) });
  }
  if (Array.isArray(value)) {
    return value.map((item, i) => createElement(Fragment, { key: i }, wrapChildren(item)));
  }
  return value;
}

function HostFrame({ children }: { node: UiNode; children?: ReactNode }) {
  // React renders `children` inside `renderToStaticMarkup` before running any sibling after it.
  return createElement("div", null, children, createElement(PopStack));
}

function PopStack() {
  capture.stack.pop();
  return null;
}

export function hostComponent(type: string) {
  return function Host(props: Record<string, unknown>) {
    const rawStyle =
      typeof props.style === "function"
        ? (props.style as (s: { pressed: boolean }) => unknown)({ pressed: false })
        : props.style;
    const node: UiNode = { type, props, style: flattenStyle(rawStyle), children: [] };
    const parent = capture.stack[capture.stack.length - 1];
    if (parent) parent.children.push(node);
    else capture.roots.push(node);

    const children = wrapChildren(props.children as ReactNode);
    capture.stack.push(node);
    return createElement(HostFrame, { node }, createElement("div", null, children));
  };
}

const FlatListHost = hostComponent("FlatList");

/** The item a list starts on and its neighbours, as a list of pages one screen wide draws them. */
function MockFlatList(props: {
  data: readonly unknown[];
  initialScrollIndex?: number;
  renderItem: (row: { item: unknown; index: number }) => ReactNode;
}) {
  const at = props.initialScrollIndex ?? 0;
  const from = Math.max(0, at - 1);
  const rows = props.data.slice(from, at + 2).map((item, i) => {
    const index = from + i;
    return createElement(Fragment, { key: index }, props.renderItem({ item, index }));
  });
  return createElement(FlatListHost, props as unknown as Record<string, unknown>, ...rows);
}

const Insets = createContext({ top: 47, bottom: 34, left: 0, right: 0 });

/** Shared React Native / Expo mock host modules for `vi.mock` in `src/ui/**\/*.test.tsx`. */
export const rnMocks = {
  reactNative: {
    View: hostComponent("View"),
    Text: hostComponent("Text"),
    Pressable: hostComponent("Pressable"),
    TextInput: hostComponent("TextInput"),
    Switch: hostComponent("Switch"),
    ActivityIndicator: hostComponent("ActivityIndicator"),
    ScrollView: hostComponent("ScrollView"),
    FlatList: MockFlatList,
    KeyboardAvoidingView: hostComponent("KeyboardAvoidingView"),
    Modal: hostComponent("Modal"),
    RefreshControl: hostComponent("RefreshControl"),
    Animated: {
      View: hostComponent("Animated.View"),
      Value: class {
        constructor(public value: number) {}
        interpolate = ({ outputRange }: { outputRange: readonly unknown[] }) => outputRange[0];
      },
      timing: () => ({ start: () => undefined }),
    },
    Platform: {
      get OS() {
        return testEnv.os;
      },
      select: <T>(map: Record<string, T>) => map[testEnv.os] ?? map.default,
    },
    StyleSheet: {
      create: <T extends Record<string, unknown>>(s: T): T => s,
      flatten: flattenStyle,
      hairlineWidth: 0.5,
      absoluteFill: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0 },
    },
    useColorScheme: () => testEnv.scheme,
    useWindowDimensions: () => ({
      width: testEnv.width,
      height: testEnv.height,
      scale: 3,
      fontScale: testEnv.fontScale,
    }),
    AccessibilityInfo: {
      announceForAccessibility: (msg: string) => testEnv.announced.push(msg),
      isReduceMotionEnabled: async () => false,
      addEventListener: () => ({ remove: () => undefined }),
    },
    Share: { share: async () => ({ action: "sharedAction" }) },
    TurboModuleRegistry: { get: () => null },
    Keyboard: { addListener: () => ({ remove: () => undefined }), dismiss: () => undefined },
    ActionSheetIOS: { showActionSheetWithOptions: () => undefined },
    Alert: { alert: () => undefined, prompt: () => undefined },
  },
  safeArea: {
    SafeAreaInsetsContext: Insets,
    useSafeAreaInsets: () => useContext(Insets),
  },
  expoSymbols: {
    SymbolView: hostComponent("Icon"),
  },
  expoHaptics: {
    selectionAsync: async () => {
      testEnv.haptics++;
    },
  },
  expoRouter: {
    router: {
      push: (href: string) => testEnv.pushed.push(href),
      replace: (href: string) => testEnv.replaced.push(href),
      back: () => testEnv.backed++,
      canGoBack: () => true,
    },
    useLocalSearchParams: () => testEnv.params,
  },
};
