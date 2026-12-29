/**
 * Lightweight Node React 19 rendering harness for `src/ui/` component tests (zero jsdom, zero extra npm deps).
 * Captures every rendered RN host primitive, its flattened style, accessibility contract, and event handlers while executing
 * real React hooks (`useTheme`, `useLayout`, `useState`, `useMemo`, `useContext`, `useSyncExternalStore`).
 */
import { createRequire, registerHooks } from "node:module";
import { pathToFileURL } from "node:url";
import { createElement, type ReactElement } from "react";
import { ColourSetProvider } from "../tokens/useTheme";
import type { ColourSet, Scheme } from "../tokens/palette";
import { capture, testEnv, type UiNode } from "./rnMocks";

export { testEnv, type UiNode } from "./rnMocks";

// Ensure Node CJS `require("react")` inside root-hoisted `react-dom/server` resolves to `apps/mobile`'s exact React package
// (matching `react-dom`'s pinned version even when another workspace hoists a newer React patch at the repo root).
const nodeRequire = createRequire(import.meta.url);
const mobileReactUrl = pathToFileURL(nodeRequire.resolve("react")).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "react") return { url: mobileReactUrl, shortCircuit: true };
    if (specifier.startsWith("react/")) {
      return { url: pathToFileURL(nodeRequire.resolve(specifier)).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const { renderToStaticMarkup } = nodeRequire("react-dom/server") as {
  renderToStaticMarkup(element: ReactElement): string;
};

export interface RenderOptions {
  scheme?: Scheme;
  colourSet?: ColourSet;
  width?: number;
  height?: number;
  fontScale?: number;
  os?: "ios" | "android" | "web";
  /** The parameters of the route the page is on; none by default. */
  params?: Record<string, string>;
}

/** Strips invisible soft hyphens and word joiners (`typeset` / `keepParts`) and normalizes NBSP for readable assertions. */
export function cleanText(value: string): string {
  return value.replace(/[\u00ad\u2060\u200b]/g, "").replace(/\u00a0/g, " ");
}

export function textOf(node: UiNode | string): string {
  if (typeof node === "string") return node;
  return node.children.map(textOf).join("");
}

function walkNodes(nodes: readonly (UiNode | string)[], out: UiNode[] = []): UiNode[] {
  for (const item of nodes) {
    if (typeof item === "string") continue;
    out.push(item);
    walkNodes(item.children, out);
  }
  return out;
}

export interface RenderedTree {
  roots: UiNode[];
  all: () => UiNode[];
  findAllByType: (type: string) => UiNode[];
  findByType: (type: string) => UiNode;
  findAllByRole: (role: string) => UiNode[];
  findByRole: (role: string) => UiNode;
  findByLabel: (label: string) => UiNode;
  text: () => string;
}

export function renderUi(element: ReactElement, options: RenderOptions = {}): RenderedTree {
  testEnv.scheme = options.scheme ?? "light";
  testEnv.width = options.width ?? 393;
  testEnv.height = options.height ?? 852;
  testEnv.fontScale = options.fontScale ?? 1;
  testEnv.os = options.os ?? "ios";
  testEnv.params = options.params ?? {};
  testEnv.pushed = [];
  testEnv.replaced = [];
  testEnv.backed = 0;
  testEnv.haptics = 0;
  testEnv.announced = [];
  capture.stack = [];
  capture.roots = [];

  const wrapped = createElement(ColourSetProvider, { value: options.colourSet ?? "obsidian" }, element);
  renderToStaticMarkup(wrapped);

  const capturedRoots = capture.roots;
  const all = () => walkNodes(capturedRoots);
  const findAllByType = (type: string) => all().filter((n) => n.type === type);
  const findAllByRole = (role: string) => all().filter((n) => n.props.accessibilityRole === role);
  const findByType = (type: string) => {
    const hit = findAllByType(type)[0];
    if (!hit) throw new Error(`No node of type '${type}' found.`);
    return hit;
  };
  const findByRole = (role: string) => {
    const hit = findAllByRole(role)[0];
    if (!hit) throw new Error(`No node with accessibilityRole='${role}' found.`);
    return hit;
  };
  const findByLabel = (label: string) => {
    const hit = all().find((n) => n.props.accessibilityLabel === label);
    if (!hit) throw new Error(`No node with accessibilityLabel='${label}' found.`);
    return hit;
  };
  return {
    roots: capturedRoots,
    all,
    findAllByType,
    findByType,
    findAllByRole,
    findByRole,
    findByLabel,
    text: () => cleanText(capturedRoots.map(textOf).join(" ")).replace(/\s+/g, " ").trim(),
  };
}

/** Invokes a Pressable's `onPress` only when it is not disabled (mirrors React Native's Pressable contract). */
export function press(node: UiNode): boolean {
  if (node.props.disabled) return false;
  const fn = node.props.onPress as (() => void) | undefined;
  if (!fn) return false;
  fn();
  return true;
}
