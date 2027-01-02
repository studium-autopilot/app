import type { DemoNetwork } from "@studium-autopilot/demo";

/**
 * The value of `-saNetwork` (screenshot builds) or `?saNetwork=` (web harness), when it names one. `open` is the campus, which the
 * demo is on anyway; named, it lets the first start reach the demo's university before anybody has signed in. A file of its own:
 * `launchArgs.web.ts` can't import from `./launchArgs`, which Metro resolves to the web file itself.
 */
export function launchNetwork(value: unknown): DemoNetwork | null {
  return value === "open" || value === "outside" || value === "offline" || value === "slow" ? value : null;
}
