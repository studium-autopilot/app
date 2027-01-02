/** Local notifications as the data layer needs them; `expoNotifier.ts` implements it with expo-notifications. */

export type NotificationPermission = "granted" | "denied" | "undetermined";

/**
 * Which of Android's notification channels a notification goes to, one per switch of Einstellungen › Mitteilungen, so a student
 * can mute one kind in Android's settings too. iOS has no channels and ignores it.
 */
export type NotificationChannelId = "dates" | "timetable" | "ilias" | "documents";

/** Where a notification belongs: its channel, and the page a tap on it opens. */
export interface NotificationTarget {
  channel: NotificationChannelId;
  route: string;
}

/** What a notification carries besides its text: the page a tap opens (`expoNotifierTap.ts`, Android: plugins/android/notifications). */
export interface NotificationData {
  route: string;
}

export const notificationData = (n: NotificationContent) => ({
  data: { route: n.target.route } satisfies NotificationData,
});

export interface NotificationContent {
  title: string;
  body: string;
  target: NotificationTarget;
}

export interface ScheduledNotification extends NotificationContent {
  id: string;
  /** Instant (ms). */
  at: number;
}

export interface Notifier {
  permission(): Promise<NotificationPermission>;
  /** Shows the system prompt (only while undetermined). */
  request(): Promise<NotificationPermission>;
  /** Cancels every pending notification of the app and schedules these instead; calls run whole, one after another. */
  replaceScheduled(list: readonly ScheduledNotification[]): Promise<void>;
  /** Shows one right away (new documents after a background refresh, changes a refresh found). */
  present(notification: NotificationContent): Promise<void>;
}
