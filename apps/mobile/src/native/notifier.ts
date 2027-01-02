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
  /** Cancels every pending notification of the app and schedules these instead; calls run whole, one after another. */
  replaceScheduled(list: readonly ScheduledNotification[]): Promise<void>;
  /** Where the system rings reminders on time only with a permission of its own (Android 12 and later); absent elsewhere. */
  punctual?: {
    /** null: this version of the system asks for none. */
    allowed(): Promise<boolean | null>;
    /** Opens the system's switch; resolves when the student is back. */
    open(): Promise<void>;
  };
  /** Shows one right away (new documents after a background refresh, changes a refresh found). */
  present(notification: NotificationContent): Promise<void>;
}
