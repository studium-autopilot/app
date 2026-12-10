/**
 * Android's entry. WorkManager may start the app's process only to run the background refresh, and then nothing renders: expo-router
 * never loads the root layout, so the task `state/current.ts` defines would be missing, and expo-task-manager would hold the run
 * until the system stops it. Loading the store here defines the task whenever the bundle runs. iOS starts the app with its window,
 * so its entry is expo-router's alone (`index.ts`).
 */
import "expo-router/entry";
import "./src/state/current";
