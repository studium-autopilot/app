/**
 * Android's launch arguments: those of the debug start URL the app was opened with (`launchUrl.ts`), read synchronously before
 * the first screen. None in other builds, and none for a start without that URL.
 */
import { getLinkingURL } from "expo-linking";
import type { LaunchArgs } from "./launchArgs";
import { launchUrlArgs } from "./launchUrl";

export type { LaunchArgs } from "./launchArgs";

export function readLaunchArgs(): LaunchArgs {
  if (process.env.EXPO_PUBLIC_SA_DEBUG === "1") {
    const args = launchUrlArgs(getLinkingURL());
    if (args) return args;
  }
  return { demo: false, route: null, date: null, network: null };
}
