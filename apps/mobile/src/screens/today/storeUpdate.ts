/**
 * Heute's card asking students on a frozen binary to install the current one (`StoreUpdateCard`). The iOS runtimes 4 (the App
 * Store's 1.0.0) and 5 (external TestFlight's 1.0.0) get no more updates after the one that brings this card
 * (docs/device-setup.md › Frozen runtimes, Philip, 07.12.): main's later features never reach them, so the card stays until
 * the student installs the App Store's version. Words only, so logic tests can import it.
 */
import type { InstalledRuntime } from "../../native/installedRuntime";

/** The iOS runtimes that get no more updates. Not runtime 3 and older: those ask oracle's host, which main never reaches. */
const FROZEN_IOS_RUNTIMES: readonly string[] = ["4", "5"];

/** Whether Heute asks the student to install the App Store's version: only an iOS binary of a frozen runtime. */
export const shouldOfferStoreUpdate = ({ os, runtime }: InstalledRuntime): boolean =>
  os === "ios" && runtime !== null && FROZEN_IOS_RUNTIMES.includes(runtime);

/** The app's App Store page (Apple id 6833452900, `eas.json` › `ascAppId`), which opens in the App Store app on iPhone and iPad. */
export const APP_STORE_URL = "https://apps.apple.com/de/app/id6833452900";

/**
 * The call to act as the title, the reason under it (Philip, 07.12.): a title that only said "no more updates" read as if the
 * app would soon stop working.
 */
export const STORE_UPDATE_TEXT = {
  title: "Jetzt die neue Version aus dem App Store laden!",
  detail: "Diese Version wird keine Updates mehr bekommen.",
  button: "Im App Store öffnen",
} as const;
