/**
 * `Notifier` on expo-notifications: date triggers for planned reminders, an immediate one for new documents. Each carries the page
 * a tap opens (`expoNotifierTap.ts`); iOS has no channels, so it leaves that part of a `target` (Android: `expoNotifier.android.ts`).
 */
import * as Notifications from "expo-notifications";
import { notificationData, type NotificationPermission, type Notifier } from "./notifier";

export { showNotificationsInForeground } from "./expoNotifierForeground";

const statusOf = (status: string): NotificationPermission =>
  status === "granted" ? "granted" : status === "denied" ? "denied" : "undetermined";

export function createExpoNotifier(): Notifier {
  // A replacement runs whole before the next starts: a refresh and a tap that both re-plan must not mix their lists.
  let replacing: Promise<void> = Promise.resolve();
  return {
    async permission() {
      // `getPermissionsAsync` blocks the one queue all of Expo's modules share until iOS answers, and on the first launch after the
      // phone started iOS can take minutes: every Keychain read behind it would wait too. This call asks the same part of iOS and
      // blocks nothing, so the other goes out only once iOS answers at all.
      await Notifications.getAllScheduledNotificationsAsync();
      return statusOf((await Notifications.getPermissionsAsync()).status);
    },
    async request() {
      const result = await Notifications.requestPermissionsAsync({
        ios: { allowAlert: true, allowSound: true, allowBadge: false },
      });
      return statusOf(result.status);
    },
    replaceScheduled(list) {
      const run = replacing.then(async () => {
        await Notifications.cancelAllScheduledNotificationsAsync();
        for (const n of list) {
          await Notifications.scheduleNotificationAsync({
            identifier: n.id,
            content: { title: n.title, body: n.body, ...notificationData(n) },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at },
          });
        }
      });
      replacing = run.catch(() => undefined);
      return run;
    },
    async present(n) {
      await Notifications.scheduleNotificationAsync({
        content: { title: n.title, body: n.body, ...notificationData(n) },
        trigger: null,
      });
    },
  };
}
