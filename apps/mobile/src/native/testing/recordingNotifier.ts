/** For tests: a `Notifier` that records what would be scheduled and shown. */
import type {
  NotificationContent,
  NotificationPermission,
  Notifier,
  NotificationTarget,
  ScheduledNotification,
} from "../notifier";

/**
 * `scheduled` and `presented` hold what the student reads (title and body; a scheduled one with its id and time), `targets` and
 * `presentedTargets` where each goes, so a test of the texts needn't spell out the channel and page of each.
 */
export function recordingNotifier(permission: NotificationPermission = "granted") {
  let current = permission;
  const scheduled: Omit<ScheduledNotification, "target">[] = [];
  const targets: NotificationTarget[] = [];
  const presented: Omit<NotificationContent, "target">[] = [];
  const presentedTargets: NotificationTarget[] = [];
  let requests = 0;
  const notifier: Notifier = {
    permission: async () => current,
    request: async () => {
      requests++;
      if (current === "undetermined") current = "granted";
      return current;
    },
    replaceScheduled: async (list) => {
      scheduled.splice(0, scheduled.length, ...list.map(({ target: _target, ...rest }) => rest));
      targets.splice(0, targets.length, ...list.map((n) => n.target));
    },
    present: async ({ target, ...text }) => {
      presented.push(text);
      presentedTargets.push(target);
    },
  };
  return { notifier, scheduled, targets, presented, presentedTargets, requests: () => requests };
}
