/**
 * Web harness only (`scripts/web-shot.mjs`): the launch arguments of `launchArgs.ts` as URL query,
 * `?saDemo=1&saRoute=/termine&saDate=2027-02-08&saNetwork=outside`; `saDemo=worst` (or `worst-<name>`), `saDemo=edge` and
 * `saDemo=large` are the demo too, with the worst, the edge or the real-size case's data (`demoVariantOf`, read by
 * `expoDeps.web.ts`). Export time has no `window`, and then no arguments.
 */
import { isIsoDate } from "@studium-autopilot/core";
import { demoVariantOf } from "@studium-autopilot/demo";
import type { LaunchArgs } from "./launchArgs";
import { launchNetwork } from "./launchNetwork";

export type { LaunchArgs } from "./launchArgs";

export function readLaunchArgs(): LaunchArgs {
  const query = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  const route = query.get("saRoute");
  const date = query.get("saDate");
  const design = query.get("saDesign");
  return {
    demo: demoVariantOf(query.get("saDemo")) !== null,
    route: route?.startsWith("/") ? route : null,
    date: isIsoDate(date) ? date : null,
    network: launchNetwork(query.get("saNetwork")),
    ...(design ? { design } : {}),
  };
}
