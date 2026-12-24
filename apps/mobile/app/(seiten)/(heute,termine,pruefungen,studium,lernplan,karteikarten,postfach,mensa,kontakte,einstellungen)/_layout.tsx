import { Stack } from "expo-router";
import { useNavigationState } from "expo-router/react-navigation";
import { Platform, View, type ViewStyle } from "react-native";
import { EVERY_PAGE } from "../../../src/runtime/pages";
import { pageStackOptions } from "../../../src/runtime/stackOptions";
import { useTheme } from "../../../src/ui";

/** Each tab's own page lies at the bottom of its stack, also under a detail a link opened. */
export const unstable_settings: Record<string, unknown> = {
  initialRouteName: "index",
  ...Object.fromEntries(EVERY_PAGE.map((page) => [page.tab, { initialRouteName: page.route }])),
};

/**
 * One tab's pages: its own at the bottom, over it whatever a student opens from there. Every page exists in every tab under the
 * same address, so a module opened from Heute lies over Heute and back leads there.
 */
export default function TabStack({ segment }: { segment: string }) {
  const { colors } = useTheme();
  const shown = useNavigationState((tabs) => tabs.routes[tabs.index]?.name === segment);
  return (
    <View style={[{ flex: 1 }, shown ? null : HIDDEN]} aria-hidden={!shown}>
      <Stack screenOptions={pageStackOptions(colors)} />
    </View>
  );
}

/** On the web a tab in the background is only covered: hidden too, the Tab key doesn't reach its buttons and it keeps its place. */
const HIDDEN = Platform.OS === "web" ? ({ visibility: "hidden" } as ViewStyle) : null;
