import { ActionSheetIOS } from "react-native";
import type { ShowActionSheet } from "./dialogModel";

export type { ActionSheetOptions } from "./dialogModel";

/**
 * iOS's own action sheet, with the options as given. The web harness gets its stand-in through the same call
 * (`web-shims/react-native`); Android draws its own (`actionSheet.android.ts`), where this call throws.
 */
export const showActionSheet: ShowActionSheet = (options, onChoose) =>
  ActionSheetIOS.showActionSheetWithOptions(options, onChoose);
