import type { NativeStackNavigationOptions } from "expo-router";
import { statusBarStyle } from "./systemAppearance";
import { DISPLAY_FONT, type Palette, type Scheme, type Theme, TYPE, TYPE_COMPACT } from "../ui/tokens";

/** The native large title in the display serif, smaller on a phone (`TYPE_COMPACT`). */
export function largeTitleStyle(colors: Palette, regular: boolean) {
  return {
    fontFamily: DISPLAY_FONT,
    fontSize: regular ? TYPE.largeTitle : TYPE_COMPACT.largeTitle,
    color: colors.text,
  };
}

/**
 * Every screen of the root stack, its sheets and the full-screen Lernsitzung included. `statusBarStyle` is the status bar
 * itself: react-native-screens asks the top screen, and one without it reads the device's appearance (`statusBarStyle`). `stage`:
 * the arrival's dark cover stands over the screens, which is no screen the system could ask.
 */
export function rootStackOptions(theme: Theme, regular: boolean, stage: boolean): NativeStackNavigationOptions {
  const { colors } = theme;
  return {
    headerShown: false,
    statusBarStyle: stage ? "light" : statusBarStyle(theme.scheme),
    contentStyle: { backgroundColor: colors.bg },
    headerTintColor: colors.accentText,
    headerTitleStyle: { color: colors.text },
    headerLargeTitleStyle: largeTitleStyle(colors, regular),
    headerShadowVisible: false,
  };
}

/**
 * The first start's bar: light on its dark stage. When the database can't be opened, `StartFailure` lies over it in the page's
 * colour, and on Android, where no fallback sets the bar (`FallbackStatusBar`), the page's style has to come from here.
 */
export function firstStartBar(scheme: Scheme, failed: boolean, os: string) {
  return failed && os === "android" ? statusBarStyle(scheme) : "light";
}

/**
 * The pages' stack: no native bar (Philip, 11.11.: "I dont like the back arrow top left it makes the Page space inefficent"; the
 * bar row above a large title cost 50–100 pt). Each page draws its head in the page (`Screen`'s `head`, `PageHead`); the swipe
 * from the left edge goes back as before.
 */
export function pageStackOptions(colors: Palette) {
  return { headerShown: false, contentStyle: { backgroundColor: colors.bg } } as const;
}
