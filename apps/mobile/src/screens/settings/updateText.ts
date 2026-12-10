import { toBerlin, type IsoDate } from "@studium-autopilot/core";
import { instant } from "../../ui/format";

/** What `expo-updates` says about the running code. */
export interface RunningUpdate {
  enabled: boolean;
  /** The code the app was installed with, no update since. */
  embedded: boolean;
  createdAt: Date | null;
}

/**
 * The Version row's second line: which update runs, as Obsidian's Einstellungen had "Updates · Version 0.6.13 installiert", so a
 * tester can tell which batch is on the phone ("Update vom Do 12.11., 02:40"). Nothing where updates are off (a simulator build).
 */
export function updateText(update: RunningUpdate, today: IsoDate): string | undefined {
  if (!update.enabled) return undefined;
  if (update.embedded || !update.createdAt) return "Stand der Installation";
  const ms = update.createdAt.getTime();
  const at = instant(ms, today);
  if (toBerlin(ms).date === today) return `Update von heute, ${at}`;
  return at.startsWith("gestern") ? `Update von ${at}` : `Update vom ${at}`;
}
