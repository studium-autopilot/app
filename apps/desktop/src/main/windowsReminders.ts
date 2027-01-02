/**
 * The reminders of the Store package (docs/desktop.md › Reminders): Windows itself holds them and shows each at its time, whether the
 * app runs or not. `reminders.exe` beside the app hands them over; one call at a time, in the order they were asked for.
 */
import type { DesktopReminder } from "@studium-autopilot/bridge";
import { handedOver } from "./handover";
import type { MainNotifier } from "./notifier";

export interface WindowsReminderDeps {
  /** Runs `reminders.exe` with `input` on its standard input; rejects with its code. */
  run(command: "sync" | "settle", input: string): Promise<void>;
  /** A call failed. Never with a reminder's words. */
  onError(error: unknown): void;
}

export function createWindowsReminders({ run, onError }: WindowsReminderDeps): MainNotifier {
  let last: Promise<void> = Promise.resolve();
  let open = 0;
  const next = (command: "sync" | "settle", input: string): Promise<void> => {
    const call = last.then(() => run(command, input));
    open++;
    last = call.catch(onError).finally(() => open--);
    return call;
  };
  return {
    check: () => void next("settle", "").catch(() => undefined),
    replace: (plan: readonly DesktopReminder[]) => next("sync", JSON.stringify(plan.map(handedOver))),
    // The student switched them off and closed the app at once: Windows would go on showing them.
    stop: () => (open > 0 ? last : undefined),
  };
}
