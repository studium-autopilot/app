import { useIsFocused } from "expo-router";
import { Tabs } from "expo-router/js-tabs";
import { useEffect } from "react";
import { BackHandler, Platform, StyleSheet, View } from "react-native";
import { desktopScreens } from "../../src/native/desktopPlatform";
import { NarrowSide } from "../../src/screens/shell/NarrowSide";
import { NavShellProvider } from "../../src/screens/shell/navShell";
import { useRefreshKeys } from "../../src/screens/shell/RefreshButton";
import { Sidebar } from "../../src/screens/shell/Sidebar";
import { SyncNoteView } from "../../src/screens/shell/SyncNote";
import { TabBar } from "../../src/screens/shell/TabBar";
import { usePagesNav, usePageShortcuts } from "../../src/screens/shell/usePagesNav";
import { backToList } from "../../src/runtime/navigation";
import { EVERY_PAGE, tabRoute } from "../../src/runtime/pages";
import { PageFrameProvider, SheetCoverProvider, StatusBand, useSheetCount, useTheme } from "../../src/ui";

/** The app starts on Heute. */
export const unstable_settings = { initialRouteName: "(heute)" };

/**
 * Every page is a tab with a stack of its own, so each keeps its place while the student is on another, and back stays in the
 * tab. The way around is drawn here, not by the navigator: a bar over a phone's page, a sidebar beside a wider one
 * (`usePagesNav`); only that follows the window, the open pages stay. No page has a native bar (each draws its head, `PageHead`),
 * so the band behind the status bar is drawn once here. Back is the swipe from the left edge, and on a page opened over another
 * the chevron on its title's line; on a tab's own page only Android's back leads on, to the list a page without a tab stands in,
 * to Heute and then out of the app. A sheet is up when the tabs lost the focus (the routes above them are all sheets) or a page's
 * own `Sheet` says so; the band then covers the head (`StatusBand`).
 * Every tab is declared: one that isn't stays blank in a release build, without an error.
 */
export default function PagesLayout() {
  const { colors } = useTheme();
  const focused = useIsFocused();
  const [sheets, reportSheet] = useSheetCount();
  const covered = !focused || sheets > 0;
  const nav = usePagesNav();
  const { form, frame, shell } = nav;
  const desktop = desktopScreens();
  useRefreshKeys(desktop);
  usePageShortcuts(nav, desktop && !covered);
  useEffect(() => {
    if (!focused) return undefined;
    // Asked before the router's own listener, which would lead to Heute.
    const back = BackHandler.addEventListener("hardwareBackPress", backToList);
    return () => back.remove();
  }, [focused]);
  return (
    <NavShellProvider value={shell}>
      <View style={[styles.window, { backgroundColor: colors.bg }]}>
        {form === "wide" ? <Sidebar nav={nav} /> : form === "bar" ? null : <NarrowSide nav={nav} />}
        <View style={[styles.pages, { paddingRight: form === "tabs" ? frame.window.right : 0 }]}>
          <PageFrameProvider frame={frame}>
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
            <StatusBand covered={covered} />
          </PageFrameProvider>
          {form === "bar" ? <TabBar nav={nav} /> : null}
          {form === "wide" ? null : (
            <SyncNoteView place={{ kind: "pages", form, clear: frame.clear, safeBottom: frame.window.bottom }} />
          )}
        </View>
      </View>
    </NavShellProvider>
  );
}

const styles = StyleSheet.create({
  window: { flex: 1, flexDirection: "row" },
  pages: { flex: 1, minWidth: 0 },
});
