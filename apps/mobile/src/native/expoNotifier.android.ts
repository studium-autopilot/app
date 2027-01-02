/**
 * Android's `Notifier` on expo-notifications: the same plan and texts as iOS (`expoNotifier.ts`), each notification in the
 * channel of its switch (`NotificationTarget`), with the page a tap opens. The lock screen shows them as an iPhone's does, in the
 * neutral words of `notificationText.ts`; a student who hides sensitive content there gets Android's own placeholder (private:
 * plugins/android/notifications). The channels ask for the same, but Android leaves a channel's lock-screen setting to the
 * student and ignores an app's (a new channel reads "no override"), so the notification's own visibility is what counts.
 * Silent as iOS's, which plays no sound for them either; a banner as iOS's (high importance). A reminder rings on time once the
 * student has allowed exact alarms ("Pünktlich erinnern", `punctual`), which expo-notifications then plans by itself; without, up to
 * an hour late (Android's limit for an inexact alarm), later still while the battery saver is on.
 */
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { androidPermission, keystoreAskedMark, type AskedMark } from "./expoNotifierPermission.android";
import type { NotificationChannelId, NotificationContent, Notifier } from "./notifier";
import { movePlan, type ReminderSystem } from "./pendingReminders";

export { showNotificationsInForeground } from "./expoNotifierForeground";

/** The channels as Android's settings list them, named as the switches in Einstellungen › Mitteilungen. */
export const CHANNELS: Record<NotificationChannelId, { name: string; description: string }> = {
  dates: {
    name: "Fristen und Prüfungen",
    description: "Pflichtfristen, Prüfungen, Anmeldungen und ihre Verschiebungen",
  },
  timetable: { name: "Ausfälle und Raumänderungen", description: "Auch neue Zeiten, für die nächsten 14 Tage" },
  ilias: { name: "Änderungen in ILIAS", description: "Kursseiten, Texte und neue Einträge" },
  documents: { name: "Neue Unterlagen", description: "Nach einer Aktualisierung im Hintergrund" },
};

/** What the notification carries for the app's native part: the page a tap opens (plugins/android/notifications). */
export interface NotificationData {
  route: string;
}

export const notificationData = (n: NotificationContent): NotificationData => ({ route: n.target.route });

function setUpChannels(): Promise<void> {
  return Promise.all(
    Object.entries(CHANNELS).map(([id, channel]) =>
      Notifications.setNotificationChannelAsync(id, {
        ...channel,
        importance: Notifications.AndroidImportance.HIGH,
        lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
        sound: null,
        enableVibrate: false,
        showBadge: false,
      }),
    ),
  ).then(() => undefined);
}

/** Its moment has passed. expo says it as `value` on Android (`DateTrigger` in its NotificationTriggers.kt). */
const isOver = (trigger: Notifications.NotificationTrigger): boolean =>
  trigger !== null && "value" in trigger && typeof trigger.value === "number" && trigger.value <= Date.now();

const reminders: ReminderSystem<Notifications.NotificationRequest> = {
  // Without exact alarms Android may ring one up to an hour late and lists it until then: the new plan no longer has it, and it
  // must still come.
  pending: async () =>
    (await Notifications.getAllScheduledNotificationsAsync()).filter(({ trigger }) => !isOver(trigger)),
  // Every one is set again, in place: an alarm set before the student allowed exact ones would stay late.
  same: () => false,
  add: (n) =>
    Notifications.scheduleNotificationAsync({
      identifier: n.id,
      content: { title: n.title, body: n.body, data: { ...notificationData(n) } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: n.target.channel },
    }),
  remove: (id) => Notifications.cancelScheduledNotificationAsync(id),
  limit: Infinity,
};

/** Android 12: the first version that asks the student about exact alarms. */
const ASKS_EXACT_ALARMS = 31;

export function createExpoNotifier(asked: AskedMark = keystoreAskedMark()): Notifier {
  // Each notification names its channel, and one whose channel is missing lands in expo's fallback channel, outside the one the
  // student can mute for its kind: the channels exist before the first is scheduled or shown. Set again at each start, so their
  // names follow the app's.
  let channels: Promise<void> | null = null;
  const ready = () =>
    (channels ??= setUpChannels().catch((error: unknown) => {
      channels = null;
      throw error;
    }));
  // A replacement runs whole before the next starts: a refresh and a tap that both re-plan must not mix their lists.
  let replacing: Promise<void> = Promise.resolve();
  return {
    async permission() {
      return androidPermission(await Notifications.getPermissionsAsync(), await asked.read());
    },
    async request() {
      // Android 13 and later ask for POST_NOTIFICATIONS; before that they are allowed from the install.
      const answer = await Notifications.requestPermissionsAsync();
      await asked.set();
      return androidPermission(answer, true);
    },
    replaceScheduled(list) {
      const run = replacing.then(async () => {
        await ready();
        // Nothing planned means reminders are switched off: everything goes, whatever Android says is pending.
        await (list.length ? movePlan(reminders, list) : Notifications.cancelAllScheduledNotificationsAsync());
      });
      replacing = run.catch(() => undefined);
      return run;
    },
    punctual: {
      allowed: async () =>
        Number(Platform.Version) < ASKS_EXACT_ALARMS
          ? null
          : (await Notifications.getExactAlarmPermissionsAsync()).granted,
      open: async () => void (await Notifications.requestExactAlarmPermissionsAsync()),
    },
    async present(n) {
      await ready();
      await Notifications.scheduleNotificationAsync({
        content: { title: n.title, body: n.body, data: { ...notificationData(n) } },
        trigger: { channelId: n.target.channel },
      });
    },
  };
}
