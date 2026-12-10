/**
 * What the relay's setup steps share (`setup.ts`, `devices.ts`): the side that holds the space's secrets (`keeper.ts`, the
 * runtime's `relaySetup`), and what the device values keep of an outcome. Nothing goes to the relay in demo mode (whose data is
 * invented), nor without the relay's deps (a build without the relay).
 */
import { RELAY_DEFAULTS, type SyncValues } from "../../data/deviceRepo";
import type { Runtime } from "../runtime";
import { setSync } from "../sync/runSync";
import { failedWith, type Failed, type RelayKeeper } from "./keeper";

/** The side that holds the space's secrets, or why there is none (demo mode first: nothing goes then, whatever the build has). */
export function keeperOf(rt: Runtime): RelayKeeper | Failed {
  if (rt.device.demo) return failedWith("demo");
  const keeper = rt.deps.relaySetup;
  return keeper && rt.deps.relay ? keeper : failedWith("unsupported");
}

export const setRelay = (rt: Runtime, patch: Partial<SyncValues>): Promise<void> => setSync(rt, "relay", patch);

/** What a failed step says of this device, kept as the sync keeps it: the server no longer knows it, or paused every request. */
export async function keepProblem<R extends { kind: string; reason?: string }>(rt: Runtime, outcome: R): Promise<R> {
  if (outcome.kind === "failed" && outcome.reason === "removed") await setRelay(rt, { problem: "removed" });
  if (outcome.kind === "failed" && outcome.reason === "paused") await setRelay(rt, { problem: "paused" });
  return outcome;
}

/** Not set up: the switch off, no consent, no marks; a later setup starts from nothing. */
export const relayOff = (rt: Runtime): Promise<void> => setSync(rt, "relay", RELAY_DEFAULTS);
