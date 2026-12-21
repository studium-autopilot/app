import type { DeviceSettings } from "../state/store";
import type { Scheme } from "../ui/tokens";

/**
 * Darstellung as the value for `Appearance.setColorScheme`: the windows' appearance, which iOS's own parts take on (sheets,
 * menus, pickers, alerts) and `useColorScheme` then reports. "unspecified" leaves it to the device.
 */
export function windowColorScheme(appearance: DeviceSettings["appearance"]): "light" | "dark" | "unspecified" {
  return appearance === "system" ? "unspecified" : appearance;
}

/**
 * The status bar on a page of `scheme`: dark text on a light page, light on a dark one. Every native-stack screen needs it as
 * `statusBarStyle`: react-native-screens asks the top screen for the bar, and a screen without one ("auto") reads the device's
 * appearance, not the window's, so Hell on a dark iPad drew white text on the light page.
 */
export function statusBarStyle(scheme: Scheme): "dark" | "light" {
  return scheme === "dark" ? "light" : "dark";
}
