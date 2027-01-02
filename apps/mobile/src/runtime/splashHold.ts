import * as SplashScreen from "expo-splash-screen";

/** The splash goes after this long even if the first picture never reports itself. */
const LIMIT_MS = 1500;

let held = false;

/** A first picture that begins as the splash's own keeps it up until its mark is really drawn: otherwise there are frames without one. */
export function holdSplash(): void {
  if (held) return;
  held = true;
  setTimeout(releaseSplash, LIMIT_MS);
}

export function releaseSplash(): void {
  if (!held) return;
  held = false;
  void SplashScreen.hideAsync().catch(() => {});
}

export const splashIsHeld = (): boolean => held;
