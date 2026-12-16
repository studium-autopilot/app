/**
 * Web harness only (metro.config.mjs): `@expo/ui/swift-ui/modifiers` as plain data. Each modifier, and each `shapes.*`, returns
 * `{ modifier, args }`; `swift-ui.js` reads the few it renders (labels, colours, tags) and ignores the rest. A modifier missing
 * here is undefined and fails the page loudly: add it to the list.
 */
const call = (name) => (...args) => ({ modifier: name, args });

export const shapes = new Proxy({}, { get: (_, name) => call(`shape.${String(name)}`) });

export const accessibilityAddTraits = call("accessibilityAddTraits");
export const accessibilityLabel = call("accessibilityLabel");
export const accessibilityValue = call("accessibilityValue");
export const animation = call("animation");
/** SwiftUI's animations as data, as the modifiers: the stand-ins don't animate. */
export const Animation = new Proxy({}, { get: (_, name) => call(`Animation.${String(name)}`) });
export const background = call("background");
export const buttonStyle = call("buttonStyle");
export const clipShape = call("clipShape");
export const contentShape = call("contentShape");
export const datePickerStyle = call("datePickerStyle");
export const environment = call("environment");
export const fixedSize = call("fixedSize");
export const font = call("font");
export const foregroundStyle = call("foregroundStyle");
export const frame = call("frame");
export const glassEffect = call("glassEffect");
export const kerning = call("kerning");
export const labelsHidden = call("labelsHidden");
export const layoutPriority = call("layoutPriority");
export const lineLimit = call("lineLimit");
export const monospacedDigit = call("monospacedDigit");
export const multilineTextAlignment = call("multilineTextAlignment");
export const onGeometryChange = call("onGeometryChange");
export const padding = call("padding");
export const pickerStyle = call("pickerStyle");
export const presentationDetents = call("presentationDetents");
export const presentationDragIndicator = call("presentationDragIndicator");
export const tag = call("tag");
export const textCase = call("textCase");
export const tint = call("tint");
