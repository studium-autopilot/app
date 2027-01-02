/** The smoke test's check of the small programs only the Store package carries (`storeExtensions.mjs`): each compiles and settles its cases. */
import { buildReminders } from "./reminders.mjs";
import { checkReminders } from "./remindersCheck.mjs";
import { buildWidgets } from "./widgets.mjs";
import { checkWidgets } from "./widgetsCheck.mjs";

export async function checkHelpers(step) {
  buildReminders();
  step(`reminders.exe compiles and settles ${checkReminders()} cases`);
  await buildWidgets();
  step(`widgets.exe compiles and hands over the right card in ${checkWidgets()} cases`);
}
