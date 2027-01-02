/** Local notifications as the data layer needs them; `expoNotifier.ts` implements it with expo-notifications. */

export type NotificationPermission = "granted" | "denied" | "undetermined";

/**
 * Which of Android's notification channels a notification goes to, one per switch of Einstellungen › Mitteilungen, so a student
 * can mute one kind in Android's settings too. iOS has no channels and ignores it.
 */
export type NotificationChannelId = "dates" | "timetable" | "ilias" | "documents";

/** Where a notification belongs: its channel, and the page a tap on it opens (Android; iOS opens the app as it was). */
export interface NotificationTarget {
  channel: NotificationChannelId;
  route: string;
}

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
  /**
   * Makes these the app's pending notifications; calls run whole, one after another. Rejects when the system refused or didn't
   * answer one of them; the others are planned all the same.
   */
  replaceScheduled(list: readonly ScheduledNotification[]): Promise<void>;
  /** Shows one right away (new documents after a background refresh, changes a refresh found). */
  present(notification: NotificationContent): Promise<void>;
}
