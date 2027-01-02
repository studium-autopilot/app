/**
 * Shows the app's notifications through Windows and takes the click on one: the window comes to the front and the page opens the
 * notification's page. The route waits here until the page fetches it, because a missed reminder can be clicked before the page
 * has loaded. Without a sound, as on the phones.
 */
import type { Notification, NotificationConstructorOptions } from "electron";
import type { DesktopNotification } from "@studium-autopilot/bridge";
import { launchOfRoute } from "./handover";

type Toast = Pick<Notification, "on" | "once" | "show">;

/** A notification stays clickable in Windows' notification centre only while its object lives; more than these are never there. */
const KEPT = 50;

export interface ToastDeps {
  /**
   * A Store package: a notification names its page to Windows, and every click comes back from there (`windowsNotifications.ts`), also one
   * after the app quit. Listening to the notification itself as well would open the page twice.
   */
  outlives: boolean;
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

const escaped = (text: string) => text.replace(/[&<>"]/g, (character) => `&#${character.charCodeAt(0)};`);
const toastXml = ({ title, body, route }: DesktopNotification) =>
  `<toast launch="${escaped(launchOfRoute(route))}"><visual><binding template="ToastGeneric"><text>${escaped(title)}</text>` +
  `<text>${escaped(body)}</text></binding></visual><audio silent="true"/></toast>`;

export function createToasts({ outlives, create, opened, onFailed }: ToastDeps): Toasts {
  const shown: Toast[] = [];
  let waiting: string | null = null;
  const clicked = (route: string) => {
    waiting = route;
    opened(route);
  };
  return {
    clicked,
    show(notification) {
      const { title, body, route } = notification;
      const toast = create(outlives ? { toastXml: toastXml(notification) } : { title, body, silent: true });
      if (!outlives) toast.once("click", () => clicked(route));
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
