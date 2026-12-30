/**
 * Background refresh through expo-background-task. On iOS it submits a BGProcessingTask, which runs while the device lies idle, and
 * our own module a BGAppRefreshTask for the day (`modules/background-time`), both for this one task; on Android it queues one WorkManager job
 * that needs a network, starts no sooner than the interval and is queued again after each run. The system decides when it runs and
 * for how long; the refresh log in Einstellungen shows each run. The store gives the first refresh a 25 s budget, then rounds of
 * the documents that are left until the task's limit (`services/backgroundRounds.ts`). An expiry from iOS aborts what is still
 * running; iOS may suspend the app before that is done, and the next refresh goes on from there. Android sends none: WorkManager gives a job 10 minutes, the limit stays below. Refreshing on app start and foreground
 * stays the reliable path.
 *
 * `defineBackgroundRefresh` must run when the bundle loads, before the task's run arrives: iOS may launch the app in the background
 * only to run the task, and Android may start the process without any screen, where only the entry (`index.android.ts`) runs.
 */
import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { AppRegistry, Platform } from "react-native";
import { inAppRefresh } from "../native/backgroundTime";

const BACKGROUND_REFRESH_TASK = "studium-autopilot-refresh";
/** Minutes; the system treats it as a lower bound, not a schedule. */
const MINIMUM_INTERVAL_MINUTES = 60;
/**
 * Android pauses JavaScript timers in the background unless a headless JS task runs, so expo-task-manager starts one under this
 * key while a run lasts. Its own registers a task that ends at once, and the timers stopped with it: the budget, the throttles'
 * waits and the requests' time limits never fired, and a run hung until the app came to the front. This one never ends by itself;
 * expo-task-manager ends it from native code when the run is done. Registered after expo-task-manager's (its import above), so
 * this one is used.
 */
const KEEP_TIMERS_TASK = "expo-task-manager";

/** `run` gets a signal that fires when iOS ends the task before it is done (never on Android), and whether this is iOS's short app refresh. */
export function defineBackgroundRefresh(run: (expired: AbortSignal, short: boolean) => Promise<void>): void {
  if (TaskManager.isTaskDefined(BACKGROUND_REFRESH_TASK)) return;
  if (Platform.OS === "android")
    AppRegistry.registerHeadlessTask(KEEP_TIMERS_TASK, () => () => new Promise<void>(() => undefined));
  TaskManager.defineTask(BACKGROUND_REFRESH_TASK, async () => {
    const expired = new AbortController();
    const subscription = BackgroundTask.addExpirationListener(() => expired.abort());
    try {
      await run(expired.signal, inAppRefresh());
      return BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    } finally {
      subscription.remove();
    }
  });
}

/**
 * Asks the system to schedule the task. The status is `Restricted` only in the iOS simulator (Android always reports `Available`): the
 * module reads neither iOS's Background App Refresh switch nor Android's battery restriction, so with either set the task is
 * registered anyway, and how seldom it then runs shows in the refresh log.
 */
export async function registerBackgroundRefresh(): Promise<boolean> {
  if ((await BackgroundTask.getStatusAsync()) !== BackgroundTask.BackgroundTaskStatus.Available) return false;
  if (!(await TaskManager.isTaskRegisteredAsync(BACKGROUND_REFRESH_TASK))) {
    await BackgroundTask.registerTaskAsync(BACKGROUND_REFRESH_TASK, { minimumInterval: MINIMUM_INTERVAL_MINUTES });
  }
  return true;
}
