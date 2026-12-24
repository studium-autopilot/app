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
  let silent = false;
  let unanswered: (() => void)[] = [];
  let studentAnswers: ((answer: NotificationPermission) => void) | null = null;
  let studentAway = false;
  const notifier: Notifier = {
    permission: async () => {
      if (silent) await new Promise<void>((resolve) => unanswered.push(resolve));
      return current;
    },
    request: async () => {
      requests++;
      if (studentAway) current = await new Promise<NotificationPermission>((resolve) => (studentAnswers = resolve));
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
  return {
    notifier,
    scheduled,
    targets,
    presented,
    presentedTargets,
    requests: () => requests,
    /** From now on the system doesn't answer whether the app may, until `answer`. */
    fallSilent: () => void (silent = true),
    /** The system answers, also those who asked while it was silent. */
    answer(permission: NotificationPermission) {
      current = permission;
      silent = false;
      for (const go of unanswered) go();
      unanswered = [];
    },
    /** The system's question stays on the screen until `tap`. */
    leaveQuestionOpen: () => void (studentAway = true),
    tap: (permission: NotificationPermission) => studentAnswers?.(permission),
  };
}
