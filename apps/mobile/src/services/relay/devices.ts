/**
 * The student's devices in the relay space, from a member (docs/sync.md › The relay's switch): a code for another device (valid 10
 * minutes; "Neuer Code" replaces it), the device list with each device's own label, asked with `If-None-Match` so a code screen
 * that asks every few seconds costs the server two rows each time, and "Entfernen" for any device, this one included. The requests
 * are the keeper's (`keeper.ts`), which sends nothing without a space or while the server paused every request or no longer knows
 * this device; here is what the device values keep of them. Nothing is sent in demo mode.
 */
import type { Runtime } from "../runtime";
import { keeperOf, keepProblem, relayOff, setRelay } from "./common";
import type { CodeOutcome, MembersOutcome, RelayOutcome } from "./keeper";

/** "Gerät hinzufügen", "Neuer Code": a code under which this device leaves S, its space and its label for 10 minutes. */
export async function issueRelayCode(rt: Runtime, label: string): Promise<CodeOutcome> {
  const keeper = keeperOf(rt);
  return "reason" in keeper ? keeper : keepProblem(rt, await keeper.issueCode(label));
}

/** The devices in the space; `since` the number of the list the screen holds (null: a full one). */
export async function relayMembers(rt: Runtime, since: number | null): Promise<MembersOutcome> {
  const keeper = keeperOf(rt);
  if ("reason" in keeper) return keeper;
  const listed = await keepProblem(rt, await keeper.members(since));
  if (listed.kind === "members" && rt.device.relay.devices !== listed.members.length)
    await setRelay(rt, { devices: listed.members.length });
  return listed;
}

/**
 * "Entfernen": the device in `slot` can no longer sync; it keeps S, which only "Alle Geräte trennen und neu verbinden" makes
 * worthless. This device's own slot leaves the space here as switching off does (the last device's takes the space with it).
 */
export async function removeRelayDevice(rt: Runtime, slot: string): Promise<RelayOutcome> {
  const keeper = keeperOf(rt);
  if ("reason" in keeper) return keeper;
  const removed = await keepProblem(rt, await keeper.remove(slot));
  if (removed.kind === "failed") return removed;
  if (removed.self) await relayOff(rt);
  else if (rt.device.relay.devices !== null) await setRelay(rt, { devices: Math.max(1, rt.device.relay.devices - 1) });
  return { kind: "ok" };
}
