/**
 * Shows the app's notifications through Windows and takes the click on one: the window comes to the front and the page opens the
 * notification's page. The route waits here until the page fetches it, because a missed reminder can be clicked before the page
 * has loaded. Without a sound, as on the phones.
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
}

export interface Toasts {
  show(notification: DesktopNotification): void;
  /** A click on a reminder Windows showed for the app (`handover.ts`): opens its page as a click on one of these does. */
  clicked(route: string): void;
  /** The clicked notification's route, once; null when none waits. */
  takeOpened(): string | null;
}

export function createToasts({ create, opened, onFailed }: ToastDeps): Toasts {
  const shown: Toast[] = [];
  let waiting: string | null = null;
  const clicked = (route: string) => {
    waiting = route;
    opened(route);
  };
  return {
    clicked,
    show({ title, body, route }) {
      const toast = create({ title, body, silent: true });
      toast.once("click", () => clicked(route));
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
