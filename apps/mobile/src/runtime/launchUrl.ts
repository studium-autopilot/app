import { isIsoDate } from "@studium-autopilot/core";
import type { LaunchArgs } from "./launchArgs";
import { launchNetwork } from "./launchNetwork";

/**
 * Android's launch arguments (debug builds only, EXPO_PUBLIC_SA_DEBUG=1): Android has no argument domain as iOS has, so a debug
 * build reads them from its start URL, `adb shell am start -a android.intent.action.VIEW -d
 * "studiumautopilot://sa-debug?demo=1&route=/termine&date=2027-02-08&network=outside"`. Null for any other URL, and for every
 * URL in other builds: Metro folds the check, so the reader isn't in a release bundle (CI's grep for "sa-debug").
 */
export function launchUrlArgs(url: string | null): LaunchArgs | null {
  if (process.env.EXPO_PUBLIC_SA_DEBUG !== "1") return null;
  const match = /^(?:studiumautopilot:\/\/\/?|\/)?sa-debug\/?(?:\?([^#]*))?(?:#.*)?$/.exec(url ?? "");
  if (!match) return null;
  const query = new Map<string, string>();
  for (const pair of (match[1] ?? "").split("&")) {
    const [key = "", value = ""] = pair.split("=");
    try {
      if (key) query.set(decodeURIComponent(key), decodeURIComponent(value.replace(/\+/g, " ")));
    } catch {
      // A broken escape names nothing.
    }
  }
  const route = query.get("route");
  const date = query.get("date");
  return {
    demo: query.get("demo") === "1",
    route: route?.startsWith("/") ? route : null,
    date: isIsoDate(date) ? date : null,
    network: launchNetwork(query.get("network")),
    ...(query.get("start") === "1" ? { start: true } : {}),
  };
}
