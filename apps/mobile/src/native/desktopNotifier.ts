/**
 * The Windows app's `Notifier` (docs/desktop.md › Reminders): the phones' plan and texts, handed to the main process, which gives
 * them to Windows or shows them while the app runs. Always "granted": Windows asks nothing and doesn't tell an Electron app when the
 * student has turned its notifications off in Windows' settings. Windows has one channel per app, so a notification's channel stays
 * behind.
 */
import type { DesktopNotification, DesktopNotifications } from "./desktopBridge";
import type { NotificationContent, Notifier } from "./notifier";

const wire = ({ title, body, target }: NotificationContent): DesktopNotification => ({
  title,
  body,
  route: target.route,
});

export const desktopNotifier = (notifications: DesktopNotifications): Notifier => ({
  permission: async () => "granted",
  request: async () => "granted",
  replaceScheduled: (list) => notifications.replace(list.map((n) => ({ id: n.id, at: n.at, ...wire(n) }))),
  present: (n) => notifications.present(wire(n)),
});
