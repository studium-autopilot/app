import { StatusBar } from "expo-status-bar";
import { Platform } from "react-native";
import type { Scheme } from "../ui/tokens";
import { statusBarStyle } from "./systemAppearance";

/**
 * React Native's own style beside the screens' (`rootStackOptions`). On iOS only the root view controller (asked when no screen
 * is) and a full-screen `Modal` use it; a `Sheet` is a page sheet: the page under it decides. Android has one bar for both, and
 * React Native sets it again at every render, over what the screen asked for: dark icons on the first start's dark stage. So
 * there the screens alone set it, and a `Modal` takes on the bar it opens over.
 */
export function FallbackStatusBar({ scheme }: { scheme: Scheme }) {
  return Platform.OS === "android" ? null : <StatusBar style={statusBarStyle(scheme)} />;
}
