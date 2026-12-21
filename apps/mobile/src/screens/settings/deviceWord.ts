import { Platform } from "react-native";
import { desktopScreens } from "../../native/desktopPlatform";
import type { DeviceWord } from "./storageText";

/**
 * "iPad" or "iPhone": the Files app names this device's own place after it ("Auf meinem iPad"). "PC" in the Windows app, whose
 * documents are in a folder of its own (`storageChoices`), and "Android" on Android, whose documents are in the folder the student
 * picked (`folderChoice`) and which has no iCloud.
 */
export const deviceWord = (): DeviceWord =>
  desktopScreens()
    ? "PC"
    : Platform.OS === "android"
      ? "Android"
      : Platform.OS === "ios" && Platform.isPad
        ? "iPad"
        : "iPhone";
