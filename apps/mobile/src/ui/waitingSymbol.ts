import type { SFSymbol } from "expo-symbols";

/**
 * A step that waits for the student's other device or assistant (a code not entered yet): an hourglass on every platform. ⋯ in a
 * circle read as a menu beside the words (on Android it is the overflow menu's ⋮), and ⋯ means "more" everywhere else in the app.
 * `os` (`Platform.OS`) no longer changes it.
 */
export const waitingSymbol = (_os?: string): SFSymbol => "hourglass";
