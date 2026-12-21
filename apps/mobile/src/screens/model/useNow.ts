import { toBerlin, type BerlinTime, type IsoDate } from "@studium-autopilot/core";
import { useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { useSnapshotSelector } from "../../state/store";
import { minuteTicker } from "./minuteTicker";

export interface Now {
  today: IsoDate;
  now: BerlinTime;
  ms: number;
}

/** The app's one minute clock (`minuteTicker`). */
const ticker = minuteTicker({
  every: (run, ms) => {
    const id = setInterval(run, ms);
    return () => clearInterval(id);
  },
  onActive: (run) => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") run();
    });
    return () => subscription.remove();
  },
});

/**
 * Berlin "now" from the store's clock; re-renders once a minute so "jetzt" and distances move on, and as soon as the app comes
 * back from the background, so Heute's greeting and date are right at once rather than at the next tick. Every screen shares
 * the one clock.
 */
export function useNow(): Now {
  const clock = useSnapshotSelector((s) => s.clock);
  useSyncExternalStore(ticker.subscribe, ticker.tick);
  const ms = clock.now();
  const now = toBerlin(ms);
  return { today: now.date, now, ms };
}
