import type { SFSymbol } from "expo-symbols";

/**
 * A step that waits for the student's other device or assistant (a code not entered yet): ⋯ in a circle on iOS and the web. On
 * Android that name draws the overflow menu's ⋮ (`web-shims/materialSymbols.js`), which read as a menu beside the words, so there
 * it is an hourglass. `os` is `Platform.OS`.
 */
export const waitingSymbol = (os: string): SFSymbol => (os === "android" ? "hourglass" : "ellipsis.circle");
