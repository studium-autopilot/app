import { ReduceMotion, withDelay, withTiming, type SharedValue } from "react-native-reanimated";
import type { Heute } from "../model/useHeute";
import type { Words } from "../pages/Waiting";

/** For how long after it nothing of the system's comes over Heute: the student is still taking it in, in ms. */
export const LOOKS = 1200;

const LATER = "Zeiten, Räume und Abgaben kommen dazu, sobald du dich verbindest.";

/** What stands over the finished week: what it holds, counted. Where no hour lies in it (`holds`) it is the semester that is theirs. */
export const weekSaid = ({ facts }: Pick<Heute, "facts">, signed: boolean, holds: boolean): Words => ({
  title: holds ? "Deine Woche." : "Dein Semester.",
  text: facts.counted ?? (signed ? null : LATER),
});

/** What lies over Heute goes. A fade is what Reduce Motion asks for, so it is never cut. */
export function clear(value: SharedValue<number>, after: number, takes = 260): void {
  value.value = withDelay(
    after,
    withTiming(0, { duration: takes, reduceMotion: ReduceMotion.Never }),
    ReduceMotion.Never,
  );
}

/** Waiting that a tap ends: "on with it". */
export function pauses() {
  let hurry = false;
  let wake: (() => void) | null = null;
  return {
    wait: (ms: number): Promise<void> =>
      hurry || ms <= 0
        ? Promise.resolve()
        : new Promise((resolve) => {
            const id = setTimeout(resolve, ms);
            wake = () => {
              clearTimeout(id);
              resolve();
            };
          }),
    skip: () => {
      hurry = true;
      wake?.();
    },
    skipped: () => hurry,
  };
}
