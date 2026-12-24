/**
 * The system's answer to "may the app send notifications", which may never come: on the first launch after the phone started, iOS
 * can leave the question open for minutes. So nobody waits for it longer than a moment. Work that needs the answer (the reminders'
 * plan, a notification) is kept instead and runs when the answer comes, once, with what the student's data say then.
 */
import type { NotificationPermission } from "../native/notifier";
import type { ConnectionsSnapshot } from "../state/connections";
import { within } from "../state/within";
import type { Runtime } from "./runtime";

/** How long a refresh waits for the answer, which comes within milliseconds where it comes at all. */
export const ANSWER_WAIT_MS = 2_000;
/** Once an answer stayed out, the next question gets only this long: a refresh asks up to four times. */
const SILENT_WAIT_MS = 200;
/** How long a refresh waits until the system has taken the reminders or a notification; what is under way goes on. */
export const HAND_OVER_MS = 5_000;

type Work = (permission: NotificationPermission) => Promise<void>;

/** What is open between the app and the system about notifications. */
export interface OpenAnswers {
  /** Those waiting for an answer now; the first one that comes, to whichever question, serves them all. */
  waiting: Set<(permission: NotificationPermission) => void>;
  /** Work whose answer stayed out, by its kind. */
  kept: Map<string, Work>;
  /** The last work of each kind under way: the next one starts after it, on what it stored. */
  running: Map<string, Promise<void>>;
  /** Until when ILIAS's changes are told, on the app's clock: late work tells what a later refresh found too. */
  iliasToldUntil: number;
  silent: boolean;
  /** The app's own question to the student, from the moment it is due until it is answered and planned for. */
  asking: Promise<void> | null;
}

export const openAnswers = (): OpenAnswers => ({
  waiting: new Set(),
  kept: new Map(),
  running: new Map(),
  iliasToldUntil: 0,
  silent: false,
  asking: null,
});

/**
 * What Einstellungen shows while the student's switch is on: iOS's answer. Not asked yet is not "on" (nothing rings), so the switch
 * reads off there and turning it on asks.
 */
const notificationState = (permission: NotificationPermission): ConnectionsSnapshot["notifications"] =>
  permission === "granted" ? "on" : permission;

/** An answer came, in time or late, or from the student: Einstellungen shows it, and what was kept for it runs. */
export function answered(rt: Runtime, permission: NotificationPermission): void {
  const { waiting, kept } = rt.answers;
  rt.answers.silent = false;
  for (const take of [...waiting]) take(permission);
  const state = rt.device.notificationsOn ? notificationState(permission) : "off";
  if (state !== rt.notifications) {
    rt.notifications = state;
    rt.changed();
  }
  const work = [...kept];
  kept.clear();
  if (work.length) void runKept(rt, work, permission);
}

async function runKept(
  rt: Runtime,
  work: readonly [string, Work][],
  permission: NotificationPermission,
): Promise<void> {
  for (const [kind, one] of work)
    await runWork(rt, kind, () => one(permission)).catch((error: unknown) => rt.deps.onError?.(error, "notifications"));
}

/** Runs `work` after the work of its kind under way; resolves when it is done, or after `HAND_OVER_MS` while it goes on. */
export function runWork(rt: Runtime, kind: string, work: () => Promise<void>): Promise<void> {
  const { running } = rt.answers;
  const run = (running.get(kind) ?? Promise.resolve()).then(work);
  const done: Promise<void> = run
    .catch(() => undefined)
    .then(() => {
      if (running.get(kind) === done) running.delete(kind);
    });
  running.set(kind, done);
  return within(run, HAND_OVER_MS);
}

/** Asks the system; null when no answer came within a moment. A late one still goes to `answered`. */
export function askSystem(rt: Runtime): Promise<NotificationPermission | null> {
  const { waiting, silent } = rt.answers;
  return new Promise((resolve, reject) => {
    const end = () => {
      clearTimeout(timer);
      waiting.delete(take);
    };
    const take = (permission: NotificationPermission) => {
      end();
      resolve(permission);
    };
    const timer = setTimeout(
      () => {
        end();
        rt.answers.silent = true;
        resolve(null);
      },
      silent ? SILENT_WAIT_MS : ANSWER_WAIT_MS,
    );
    waiting.add(take);
    rt.deps.notifier.permission().then(
      (permission) => answered(rt, permission),
      (error: unknown) => {
        end();
        reject(error as Error);
      },
    );
  });
}

/**
 * Runs `work` with the system's answer, or keeps it for a late one, also when asking failed. Kept work of the same kind stands
 * for this one too: it looks further back (`tellChanges`), and both read the student's data only when they run, so nothing rings
 * twice.
 */
export async function withAnswer(rt: Runtime, kind: string, work: Work): Promise<void> {
  const { kept } = rt.answers;
  const due = kept.get(kind) ?? work;
  kept.delete(kind);
  let permission: NotificationPermission | null = null;
  try {
    permission = await askSystem(rt);
  } finally {
    if (permission === null && !kept.has(kind)) kept.set(kind, due);
  }
  if (permission === null) return;
  const answer = permission;
  await runWork(rt, kind, () => due(answer));
}
