/**
 * Web harness only (metro.config.mjs): `@expo/ui/swift-ui` is strictly isolated to `.ios.tsx` adapters in the app itself.
 * Only the Babel-compiled `"widget"` files under `apps/mobile/widgets/*.tsx` (loaded by the debug `/debug-widgets` route and
 * drawn from their source strings by `WidgetCanvas.web.tsx`) retain dead top-level SwiftUI imports.
 */
const noop = () => null;
const mod = () => ({});

export const AccessoryWidgetBackground = noop;
export const Circle = noop;
export const HStack = noop;
export const Link = noop;
export const Rectangle = noop;
export const RoundedRectangle = noop;
export const Spacer = noop;
export const Text = noop;
export const VStack = noop;
export const ZStack = noop;

export const accessibilityLabel = mod;
export const background = mod;
export const border = mod;
export const clipShape = mod;
export const containerBackground = mod;
export const dynamicTypeSize = mod;
export const font = mod;
export const foregroundStyle = mod;
export const frame = mod;
export const layoutPriority = mod;
export const lineLimit = mod;
export const minimumScaleFactor = mod;
export const monospacedDigit = mod;
export const padding = mod;
export const shapes = new Proxy({}, { get: () => mod });
export const strikethrough = mod;
export const widgetURL = mod;
