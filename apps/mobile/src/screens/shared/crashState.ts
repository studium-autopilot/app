/** What the crash screen says (`CrashScreen`): no error text, which means nothing to a student and may hold their data. */
export const CRASH_TEXT = {
  title: "Hier ist etwas schiefgegangen",
  body: "Die App konnte diese Ansicht nicht anzeigen. Deine Daten sind sicher.",
  retry: "Erneut versuchen",
  home: "Zu Heute",
} as const;

export type CrashState = { failed: false } | { failed: true; name: string };

/** The guard's state before anything was thrown and after a retry. */
export const NO_CRASH: CrashState = { failed: false };

/** The guard's state for anything thrown, `null` too; only the error's kind is kept. */
export function crashState(error: unknown): CrashState {
  return { failed: true, name: error instanceof Error ? error.name : error === null ? "null" : typeof error };
}
