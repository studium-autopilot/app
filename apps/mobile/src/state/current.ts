/**
 * The one store the app runs on: SQLite, the expo-backed transport, Keychain and file system. Imported at module scope by
 * the root layout, so the background task is defined before the first render (iOS may start the app only to run it), and by
 * Android's entry, because Android may start the app without rendering at all (`index.android.ts`).
 */
import { createExpoDeps } from "../native/expoDeps";
import { showNotificationsInForeground } from "../native/expoNotifier";
import { nativeNightTimers } from "../native/nightTimers";
import { arrivalOver } from "../runtime/arrival";
import { defineBackgroundRefresh } from "../services/backgroundTask";
import { createAppStore } from "./appStore";

// Before the store: what it sets from now on is a timer that also fires at night.
const timers = nativeNightTimers();
export const store = createAppStore({ ...createExpoDeps(), questionMayCome: arrivalOver });
// A database that can't be opened shows on the screens (`failed`); `ready` rejecting must not be an unhandled rejection too.
void store.ready.catch(() => undefined);

defineBackgroundRefresh((expired, short) => store.backgroundRefresh(expired, short), timers);
showNotificationsInForeground();
