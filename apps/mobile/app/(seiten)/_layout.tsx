import { Stack, useIsFocused } from "expo-router";
import { View } from "react-native";
import { NavControls } from "../../src/screens/shell/NavControls";
import { SyncNoteView } from "../../src/screens/shell/SyncNote";
import { pageStackOptions } from "../../src/runtime/stackOptions";
import { SheetCoverProvider, StatusBand, usePosterUp, useSheetCount, useTheme } from "../../src/ui";

/** Heute is where the app starts and stays at the bottom of the history; a deep link to another page keeps it underneath. */
export const unstable_settings = { initialRouteName: "index" };

/**
 * Every page in one stack, with ≡ over it at the bottom right. Pages and details push; no page
 * has a native bar (each draws its head, `PageHead`), so the band behind the status bar is drawn once here. Back is the swipe
 * from the left edge, and on a detail page the chevron on its title's line. A sheet is up when this stack lost the focus (the
 * routes above it are all sheets) or a page's own `Sheet` says so; the band then covers the head (`StatusBand`). Left of ≡, what a
 * refresh the student asked for is doing (`SyncNoteView`).
 */
export default function PagesLayout() {
  const { colors } = useTheme();
  const focused = useIsFocused();
  const [sheets, reportSheet] = useSheetCount();
  // A poster fills its page up to the clock: the band would lay the paper over it.
  const poster = usePosterUp();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <SheetCoverProvider value={reportSheet}>
        <Stack screenOptions={pageStackOptions(colors)} />
      </SheetCoverProvider>
      {poster ? null : <StatusBand covered={!focused || sheets > 0} />}
      <SyncNoteView />
      <NavControls />
    </View>
  );
}
