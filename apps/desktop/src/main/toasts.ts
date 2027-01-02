/**
 * Shows the app's notifications through Windows and takes the click on one: the window comes to the front and the page opens the
 * notification's page. The route waits here until the page fetches it, because a missed reminder can be clicked before the page
 * has loaded; so does a link's (`launch.ts`), which opens the app the same way. Without a sound, as on the phones.
 */
import type { Notification, NotificationConstructorOptions } from "electron";
import type { DesktopNotification } from "@studium-autopilot/bridge";

type Toast = Pick<Notification, "on" | "once" | "show">;

/** A notification stays clickable in Windows' notification centre only while its object lives; more than these are never there. */
const KEPT = 50;

export interface ToastDeps {
  create(options: NotificationConstructorOptions): Toast;
  /** Brings the window to the front and tells the page that `route` waits (`takeOpened`). */
  opened(route: string): void;
  /** Windows refused one, by its own words (a code): never the notification's. */
  onFailed(reason: string): void;
  /** The page the app was started for, by a link or a click, or null. */
  startedWith: string | null;
}

export interface Toasts {
  show(notification: DesktopNotification): void;
  /** Opens `route` in the running app: a link's, or a reminder's Windows showed for the app (`handover.ts`). */
  open(route: string): void;
  /** The route the student asked for, once; null when none waits. */
  takeOpened(): string | null;
}

export function createToasts({ create, opened, onFailed, startedWith }: ToastDeps): Toasts {
  const shown: Toast[] = [];
  let waiting = startedWith;
  const open = (route: string) => {
    waiting = route;
    opened(route);
  };
  return {
    open,
    show({ title, body, route }) {
      const toast = create({ title, body, silent: true });
      toast.once("click", () => open(route));
      toast.on("failed", (_event, reason) => onFailed(reason));
      shown.push(toast);
      if (shown.length > KEPT) shown.shift();
      toast.show();
    },
    takeOpened() {
      const route = waiting;
      waiting = null;
      return route;
    },
  };
}
