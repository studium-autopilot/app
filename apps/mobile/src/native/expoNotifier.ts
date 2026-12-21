/**
 * `Notifier` on expo-notifications: date triggers for planned reminders, an immediate one for new documents. iOS has no channels
 * and opens the app as it was on a tap, so it uses neither part of a notification's `target` (Android: `expoNotifier.android.ts`).
 */
import * as Notifications from "expo-notifications";
import type { NotificationPermission, Notifier } from "./notifier";

export { showNotificationsInForeground } from "./expoNotifierForeground";

const statusOf = (status: string): NotificationPermission =>
  status === "granted" ? "granted" : status === "denied" ? "denied" : "undetermined";

export function createExpoNotifier(): Notifier {
  // A replacement runs whole before the next starts: a refresh and a tap that both re-plan must not mix their lists.
  let replacing: Promise<void> = Promise.resolve();
  return {
    async permission() {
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
            content: { title: n.title, body: n.body },
            trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at },
          });
        }
      });
      replacing = run.catch(() => undefined);
      return run;
    },
    async present(n) {
      await Notifications.scheduleNotificationAsync({ content: { title: n.title, body: n.body }, trigger: null });
    },
  };
}
