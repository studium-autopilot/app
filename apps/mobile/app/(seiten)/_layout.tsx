import { useIsFocused } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { Platform, View } from "react-native";
import { NavControls } from "../../src/screens/shell/NavControls";
import { SyncNoteView } from "../../src/screens/shell/SyncNote";
import { EVERY_PAGE, tabRoute } from "../../src/runtime/pages";
import { SheetCoverProvider, StatusBand, useSheetCount, useTheme } from "../../src/ui";

/** The app starts on Heute. */
export const unstable_settings = { initialRouteName: "(heute)" };

/**
 * Every page of ≡ is a tab with a stack of its own, so each keeps its place while the student is on another, and back stays in the
 * tab. Nothing is drawn as a tab bar: ≡ floats over the pages at the bottom right. No page has a native bar (each draws its head,
 * `PageHead`), so the band behind the status bar is drawn once here. Back is the swipe from the left edge, and on a page opened
 * over another the chevron on its title's line; on a tab's own page only Android's back leads on, to Heute and then out of the
 * app. A sheet is up when the tabs lost the focus (the routes above them are all sheets) or a page's own `Sheet` says so; the band
 * then covers the head (`StatusBand`). Left of ≡, what a refresh the student asked for is doing (`SyncNoteView`).
 * Every tab is declared: one that isn't stays blank in a release build, without an error.
 */
export default function PagesLayout() {
  const { colors } = useTheme();
  const focused = useIsFocused();
  const [sheets, reportSheet] = useSheetCount();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <SheetCoverProvider value={reportSheet}>
        <Tabs
          backBehavior={Platform.OS === "android" ? "initialRoute" : "none"}
          screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
          tabBar={() => null}
        >
          {EVERY_PAGE.map((page) => (
            <Tabs.Screen key={page.tab} name={tabRoute(page.tab)} />
          ))}
        </Tabs>
      </SheetCoverProvider>
      <StatusBand covered={!focused || sheets > 0} />
      <SyncNoteView />
      <NavControls />
    </View>
  );
}
