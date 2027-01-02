/**
 * A tapped notification on iPhone and iPad. Android's native part opens the page as a link (plugins/android/notifications), and the
 * Windows app's window hears of a click by itself, so only iOS asks expo-notifications.
 */
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import type { NotificationData } from "./notifier";

/**
 * Call once at app start: `open` gets the page each tapped notification is about. A tap that started the app reached it before this
 * runs, or reaches it just after; expo may then hand over the same one twice, and it opens once. A notification planned by a version
 * that sent no page opens the app as it was.
 */
export function openTappedNotifications(open: (route: string) => void): void {
  if (Platform.OS !== "ios") return;
  let last: string | null = null;
  const take = ({ notification }: Notifications.NotificationResponse) => {
    const { request, date } = notification;
    const tap = `${request.identifier} ${date}`;
    const { route } = (request.content.data ?? {}) as Partial<NotificationData>;
    if (tap === last || typeof route !== "string" || !/^\/(?!\/)/.test(route)) return;
    last = tap;
    open(route);
  };
  Notifications.addNotificationResponseReceivedListener(take);
  const started = Notifications.getLastNotificationResponse();
  if (started) take(started);
}
