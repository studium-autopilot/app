/** Who shows the app's notifications and holds its reminders (docs/desktop.md › Reminders), and how a click reaches the page. */
import { dirname, join } from "node:path";
import { Notification } from "electron";
import { systemClock } from "@studium-autopilot/core";
import { routeOfClick } from "./handover";
import { runHelper } from "./helper";
import { createNotifier, planFile, type MainNotifier } from "./notifier";
import { createToasts, type Toasts } from "./toasts";
import { createWindowsReminders } from "./windowsReminders";

export interface WindowsNotifications {
  /** Windows itself holds the reminders: a Store package only. */
  whenClosed: boolean;
  toasts: Toasts;
  reminders: MainNotifier;
  /** From now on a click opens its page, also the one that started the app. */
  takeClicks(): void;
}

/** `data`: the app's data folder. `startedWith`, `opened`: as in `ToastDeps`. */
export function windowsNotifications(
  data: string,
  startedWith: string | null,
  opened: (route: string) => void,
): WindowsNotifications {
  // Only a Store package has the identity Windows takes reminders from (`scripts/storeExtensions.mjs`).
  const whenClosed = process.windowsStore === true;
  const toasts = createToasts({
    create: (options) => new Notification(options),
    opened,
    startedWith,
    onFailed: (reason) => console.error("Studium Autopilot: Windows showed no notification:", reason),
  });
  const onError = (error: unknown) =>
    console.error("Studium Autopilot: the reminders could not be saved:", (error as { code?: unknown }).code);
  return {
    whenClosed,
    toasts,
    reminders: whenClosed
      ? createWindowsReminders({ run: runHelper(join(dirname(process.execPath), "reminders.exe")), onError })
      : createNotifier({
          plan: planFile(join(data, "reminders.json")),
          clock: systemClock,
          show: toasts.show,
          onError,
        }),
    takeClicks() {
      if (!whenClosed) return;
      // Electron takes a click that started the app from Windows only once it was asked for notifications at all.
      Notification.isSupported();
      Notification.handleActivation((click) => {
        const route = routeOfClick(click.arguments);
        if (route !== null) toasts.open(route);
      });
    },
  };
}
