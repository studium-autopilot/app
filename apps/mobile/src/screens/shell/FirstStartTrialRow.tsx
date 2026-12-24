import { router } from "expo-router";
import { desktopScreens } from "../../native/desktopPlatform";
import { folderChoice } from "../../native/folderChoice";
import { RowGroup, SettingRow } from "../../ui";

/**
 * Only on the branch trial/tabs: opens the first start over a store of its own. Not on Android, whose storage step picks a real
 * folder, nor in the Windows app, whose welcome opens the real relay's sheet.
 */
export function FirstStartTrialRow() {
  if (folderChoice || desktopScreens()) return null;
  return (
    <RowGroup>
      <SettingRow
        symbol="play.fill"
        title="Ersten Start ansehen (Test)"
        detail="Mit erfundenen Daten, deine bleiben, wie sie sind. Zurück mit einem Wisch vom linken Rand."
        active
        onPress={() => router.push("/erster-start")}
      />
    </RowGroup>
  );
}
