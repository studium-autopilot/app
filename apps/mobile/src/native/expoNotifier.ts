/**
 * `Notifier` on expo-notifications: date triggers for planned reminders, an immediate one for new documents. iOS has no channels
 * and opens the app as it was on a tap, so it uses neither part of a notification's `target` (Android: `expoNotifier.android.ts`).
 */
import * as Notifications from "expo-notifications";
import { IOS_PENDING_LIMIT } from "../services/notificationPlan";
import type { NotificationPermission, Notifier } from "./notifier";
import { movePlan, type ReminderSystem } from "./pendingReminders";

export { showNotificationsInForeground } from "./expoNotifierForeground";

const statusOf = (status: string): NotificationPermission =>
  status === "granted" ? "granted" : status === "denied" ? "denied" : "undetermined";

/** iOS as `movePlan` needs it. iOS keeps only how long until a reminder rings, so each carries its own instant. */
const reminders: ReminderSystem<Notifications.NotificationRequest> = {
  pending: () => Notifications.getAllScheduledNotificationsAsync(),
  same: ({ content }, n) => content.title === n.title && content.body === n.body && content.data?.at === n.at,
  add: (n) =>
    Notifications.scheduleNotificationAsync({
      identifier: n.id,
      content: { title: n.title, body: n.body, data: { at: n.at } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at },
    }),
  remove: (id) => Notifications.cancelScheduledNotificationAsync(id),
  limit: IOS_PENDING_LIMIT,
};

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
      const run = replacing.then(() =>
        // Nothing planned any more (the student's switch went off): all go at once, without asking what is there.
        list.length ? movePlan(reminders, list) : Notifications.cancelAllScheduledNotificationsAsync(),
      );
      replacing = run.catch(() => undefined);
      return run;
    },
    async present(n) {
      await Notifications.scheduleNotificationAsync({ content: { title: n.title, body: n.body }, trigger: null });
    },
  };
}
