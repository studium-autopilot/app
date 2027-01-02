/** The Store package's own programs: each compiles and answers its check. */
import { buildReminders } from "./reminders.mjs";
import { checkReminders } from "./remindersCheck.mjs";

export function checkHelpers(step) {
  buildReminders();
  step(`reminders.exe compiles and settles ${checkReminders()} cases`);
}
