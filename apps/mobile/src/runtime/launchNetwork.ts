import type { DemoNetwork } from "@studium-autopilot/demo";

/**
 * The value of `-saNetwork` (screenshot builds) or `?saNetwork=` (web harness), when it names a place other than the campus. A
 * file of its own: `launchArgs.web.ts` can't import from `./launchArgs`, which Metro resolves to the web file itself.
 */
export function launchNetwork(value: unknown): DemoNetwork | null {
  return value === "outside" || value === "offline" || value === "slow" ? value : null;
}
