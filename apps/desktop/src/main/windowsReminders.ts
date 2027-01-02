/**
 * The reminders of the Store package (docs/desktop.md › Reminders): Windows itself holds them and shows each at its time, whether the
 * app runs or not. `reminders.exe` beside the app hands them over; one call at a time, in the order they were asked for.
 */
import type { DesktopReminder } from "@studium-autopilot/bridge";
import { handedOver } from "./handover";
import type { MainNotifier } from "./notifier";

type Command = "sync" | "settle" | "refresh";

export interface WindowsReminderDeps {
  /** Runs `reminders.exe` with `input` on its standard input; rejects with its code. */
  run(command: Command, input: string): Promise<unknown>;
  /** A call failed. Never with a reminder's words. */
  onError(error: unknown): void;
}

export interface WindowsReminders extends MainNotifier {
  /** Whether Windows starts the app for a refresh about once an hour while it is closed (`src/reminders/Refresh.cs`). */
  keepRefreshing(on: boolean): Promise<void>;
}

export function createWindowsReminders({ run, onError }: WindowsReminderDeps): WindowsReminders {
  let last: Promise<void> = Promise.resolve();
  let open = 0;
  const next = (command: Command, input: string): Promise<void> => {
    const call = last.then(async () => void (await run(command, input)));
    open++;
    last = call.catch(onError).finally(() => open--);
    return call;
  };
  return {
    check: () => void next("settle", "").catch(() => undefined),
    replace: (plan: readonly DesktopReminder[]) => next("sync", JSON.stringify(plan.map(handedOver))),
    keepRefreshing: (on) => next("refresh", on ? "on" : "off"),
    // The student switched them off and closed the app at once: Windows would go on showing them.
    stop: () => (open > 0 ? last : undefined),
  };
}
