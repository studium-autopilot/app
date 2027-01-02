import { isOtherProgramme } from "@studium-autopilot/core";
import { Stack, useIsFocused } from "expo-router";
import { View } from "react-native";
import { desktopScreens } from "../../src/native/desktopPlatform";
import { NavControls } from "../../src/screens/shell/NavControls";
import { useOpenFromMenu } from "../../src/screens/shell/useOpenFromMenu";
import { SyncNoteView } from "../../src/screens/shell/SyncNote";
import { pageStackOptions } from "../../src/runtime/stackOptions";
import { usePageShortcuts } from "../../src/runtime/usePageKeys";
import { useSnapshotSelector } from "../../src/state/store";
import {
  CardInsets,
  PageTopProvider,
  SheetCoverProvider,
  StatusBand,
  usePosterUp,
  useSheetCount,
  useTheme,
} from "../../src/ui";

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
  const covered = !focused || sheets > 0;
  const other = useSnapshotSelector((s) => isOtherProgramme(s.study.profile));
  const { tops, open } = useOpenFromMenu();
  usePageShortcuts(desktopScreens() && !covered, other, open);
  // A poster fills its page up to the clock: the band would lay the paper over it.
  const poster = usePosterUp();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <CardInsets>
        <SheetCoverProvider value={reportSheet}>
          <PageTopProvider value={tops}>
            <Stack screenOptions={pageStackOptions(colors)} />
          </PageTopProvider>
        </SheetCoverProvider>
        {poster ? null : <StatusBand covered={covered} />}
        <SyncNoteView />
        <NavControls onOpen={open} />
      </CardInsets>
    </View>
  );
}
