import { sheetModel, type ShowActionSheet } from "./dialogModel";
import { showDialog } from "./dialogQueue";

export type { ActionSheetOptions } from "./dialogModel";

/** The app's own bottom sheet (`ActionSheetView`): `ActionSheetIOS` throws on Android. Dismissed, it answers `cancelButtonIndex`. */
export const showActionSheet: ShowActionSheet = (options, onChoose) =>
  showDialog({
    kind: "sheet",
    sheet: sheetModel(options),
    choose: (index) => {
      const answer = index ?? options.cancelButtonIndex;
      if (answer !== undefined) onChoose(answer);
    },
  });
