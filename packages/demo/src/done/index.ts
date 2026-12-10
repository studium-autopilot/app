/**
 * The finished student (docs/demo.md › Finished study), a scenario of the web harness alone. The package's subpath export
 * `@studium-autopilot/demo/done` (`package.json` › `exports`), not `src/index.ts`, which the device's bundle holds: only the web
 * build's `expoDeps.web.ts` imports it, outside the Windows app, so neither the iPhone app nor the Windows app can load its data.
 */
import type { DemoVariant } from "../variant";
import { doneHiddenEvents } from "./hidden";
import { doneUserData } from "./student";

export const DONE_DEMO: DemoVariant = { data: "done", student: (clock) => doneUserData(clock, doneHiddenEvents()) };

/** The demo a page's `saStudent` asks for: `done` the finished student; null for anything else (the normal demo's student). */
export function doneVariantOf(value: string | null): DemoVariant | null {
  return value === "done" ? DONE_DEMO : null;
}
