/**
 * Android's answer to "may the app post notifications", as the `Notifier` reads it. From Android 13, expo-notifications calls a
 * permission it never asked for "denied" (notifications are off until it is granted), so the app would never ask and would show a
 * refusal the student never gave. Android itself can't tell "not asked yet" from "refused for good" either: both leave no prompt
 * to show a rationale for. So the app marks that it asked, and a permission that isn't granted counts as undetermined until it
 * has asked on this install. That is iOS's moment to ask, once: after a refusal the app never asks by itself again, and
 * Einstellungen says it is off in the Android settings.
 */
import * as SecureStore from "expo-secure-store";
import type { NotificationPermission } from "./notifier";

/** What expo-notifications answers (`getPermissionsAsync`, `requestPermissionsAsync`). */
export interface ExpoPermissionAnswer {
  status: string;
  canAskAgain: boolean;
}

/**
 * Unasked is undetermined whatever expo's `canAskAgain` says: expo stores "blocked" when the prompt is dismissed with Back, which
 * is no refusal, and its record goes into the app's backup, so a restore onto a new device or a reinstall would show a refusal
 * nobody gave there (A8-3). Asked, the app asks: where Android won't show its prompt it answers denied at once, and that stays.
 */
export function androidPermission(answer: ExpoPermissionAnswer, asked: boolean): NotificationPermission {
  if (answer.status === "granted") return "granted";
  return asked ? "denied" : "undetermined";
}

/** Whether the app has shown the prompt on this install, on this device. */
export interface AskedMark {
  read(): Promise<boolean>;
  set(): Promise<void>;
}

const ASKED_KEY = "notifications.asked";

/**
 * The mark lives as long as the permission does, and only where the permission does. An uninstall takes both, and a backup must
 * carry neither: restored onto another device or a reinstall, whose permission starts unasked, the mark would show a refusal
 * nobody gave there. A file in the app's files is the backup's to take as soon as its rules include files, so the mark goes into
 * expo-secure-store: its rules leave its store out of every backup, cloud and device-to-device, and its values are sealed under a
 * Keystore key that never leaves the device, so even a copy would read as unasked.
 */
export function keystoreAskedMark(): AskedMark {
  return {
    read: async () => {
      try {
        return (await SecureStore.getItemAsync(ASKED_KEY)) !== null;
      } catch {
        return false;
      }
    },
    set: async () => {
      try {
        await SecureStore.setItemAsync(ASKED_KEY, "1");
      } catch {
        // Unmarked, the next start may ask once more; Android shows its prompt at most twice.
      }
    },
  };
}
