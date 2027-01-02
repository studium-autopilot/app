/**
 * Brings the reminders the system holds to a new plan without a gap: the app can be ended at any moment (iOS suspends it in the
 * middle of a background refresh), and the student then still has every reminder both plans share. So what stays is not touched,
 * what is new or changed comes first (adding under the same id replaces in one step), and what is no longer planned goes last.
 */
import type { ScheduledNotification } from "./notifier";

/** The system's side. `Pending` is what it says it holds; `same` whether that is this reminder, unchanged. */
export interface ReminderSystem<Pending extends { identifier: string }> {
  pending(): Promise<readonly Pending[]>;
  same(held: Pending, planned: ScheduledNotification): boolean;
  add(planned: ScheduledNotification): Promise<unknown>;
  remove(id: string): Promise<unknown>;
  /** The most it holds. */
  limit: number;
}

/** How long a plan waits for the system's answers, which come within milliseconds where they come at all. */
const PATIENCE_MS = 10_000;

/**
 * Rejects when the system refused a reminder or left one without an answer, after everything else is done: the next plan reads
 * what is there and repairs what is missing.
 */
export async function movePlan<Pending extends { identifier: string }>(
  system: ReminderSystem<Pending>,
  plan: readonly ScheduledNotification[],
): Promise<void> {
  const held = new Map((await answer(system.pending())).map((one) => [one.identifier, one]));
  const planned = new Set(plan.map((one) => one.id));
  const over = [...held.keys()].filter((id) => !planned.has(id));
  const due = plan.filter((one) => {
    const there = held.get(one.id);
    return !there || !system.same(there, one);
  });
  // Above its limit the system drops reminders by itself: room is made first, and only with what is no longer planned.
  const added = due.filter((one) => !held.has(one.id)).length;
  const room = over.splice(0, Math.max(0, held.size + added - system.limit));
  const failed = [
    ...(await all(room, system.remove)),
    // All at once, the nearest first: one without an answer holds up none of the others.
    ...(await all(due, system.add)),
    ...(await all(over, system.remove)),
  ];
  if (failed.length) throw failed[0];
}

/** Asks for each at once; what was refused or stayed without an answer. */
async function all<T>(items: readonly T[], ask: (item: T) => Promise<unknown>): Promise<unknown[]> {
  const results = await Promise.allSettled(items.map((item) => answer(ask(item))));
  return results.flatMap((result) => (result.status === "rejected" ? [result.reason as unknown] : []));
}

function answer<T>(asked: Promise<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("The system left a question about the reminders without an answer")),
      PATIENCE_MS,
    );
    asked.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}
