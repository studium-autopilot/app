/**
 * The one store the app runs on: SQLite, the expo-backed transport, Keychain and file system. Imported at module scope by
 * the root layout, so the background task is defined before the first render (iOS may start the app only to run it), and by
 * Android's entry, because Android may start the app without rendering at all (`index.android.ts`).
 */
import { refreshWithoutWindow } from "../native/desktopPlatform";
import { createExpoDeps } from "../native/expoDeps";
import { showNotificationsInForeground } from "../native/expoNotifier";
import { arrivalOver } from "../runtime/arrival";
import { defineBackgroundRefresh } from "../services/backgroundTask";
import { createAppStore } from "./appStore";

export const store = createAppStore({ ...createExpoDeps(), questionMayCome: arrivalOver });
// A database that can't be opened shows on the screens (`failed`); `ready` rejecting must not be an unhandled rejection too.
void store.ready.catch(() => undefined);

defineBackgroundRefresh((expired, short) => store.backgroundRefresh(expired, short));
refreshWithoutWindow(
  () => store.backgroundRefresh(),
  () => store.foreground(),
);
showNotificationsInForeground();
