/**
 * Joining and leaving the student's relay space on this device: every step runs only after the
 * student agreed to the consent sheet (`/abgleich`, its version kept in the device value `relay`), never in demo mode. The steps
 * with the space's secrets are the keeper's (`keeper.ts`); here is what the device values keep of them.
 * - **Einrichten:** a new space through App Attest; this device draws S. **Code eingeben:** joins the space whose code was typed.
 *   Either way the secret is kept before anything else goes with it; if it can't be kept, the new slot is deleted again.
 * - **Ausschalten:** this device's credential is deleted on the server, the last device's with the whole space. S goes at once;
 *   offline, the deletion waits in `relay.delete` and goes at the next launch or foreground (`SyncBackend.cleanUp`).
 * - **Alle Geräte trennen und neu verbinden:** the space is deleted on the server, then a new one with a new S is set up here; the
 *   other devices are then removed and need a code. **Vom Server löschen:** the space is deleted and the relay is off here.
 *   Its question doesn't show the consent, so the one agreed to stays: an older one still keeps own pages here.
 * - **Eigene Seiten mit abgleichen:** a device whose student agreed before pages existed agrees to them on such a page.
 * The labels ("iPhone", "Windows-PC") come from the screens, which word them.
 */
import { RELAY_DEFAULTS, type SyncValues } from "../../data/deviceRepo";
import type { Runtime } from "../runtime";
import { keeperOf, keepProblem, relayOff, setRelay } from "./common";
import { failedWith, RELAY_CONSENT_VERSION, type JoinOutcome, type RelayOutcome } from "./keeper";

/** The consent the student agrees to now. */
const agreed = (rt: Runtime) => ({ version: RELAY_CONSENT_VERSION, at: rt.deps.clock.now() });

/** A new member: the relay on with the consent agreed to, from nothing. */
const switchOn = (rt: Runtime, devices: number | null, consent: SyncValues["consent"] = agreed(rt)) =>
  setRelay(rt, { ...RELAY_DEFAULTS, on: true, consent, devices });

/** "Zustimmen" to own pages, on a device that has the relay on: its state file carries them from the next sync on. */
export async function agreeToPages(rt: Runtime): Promise<void> {
  if (rt.device.relay.on && !rt.device.demo) await setRelay(rt, { consent: agreed(rt) });
}

/** "Zustimmen und einrichten": a new space with this device in it. `consent`: one agreed to before, on a reconnect. */
export async function setUpRelay(rt: Runtime, label: string, consent = agreed(rt)): Promise<RelayOutcome> {
  const keeper = keeperOf(rt);
  if ("reason" in keeper) return keeper;
  if (!keeper.canCreate()) return failedWith("unsupported");
  const made = await keeper.create(label, rt.device.relay.on);
  if (made.kind === "failed") return made;
  if (made.kind === "created") await switchOn(rt, 1, consent);
  return { kind: "ok" };
}

/** "Zustimmen und verbinden": joins the space of the code typed; `by` names the device whose code it was. */
export async function joinRelay(rt: Runtime, typed: string, label: string): Promise<JoinOutcome> {
  const keeper = keeperOf(rt);
  if ("reason" in keeper) return keeper;
  const joined = await keeper.join(typed, label, rt.device.relay.on);
  if (joined.kind === "joined") await switchOn(rt, null);
  return joined;
}

/**
 * The switch off: this device leaves the space (the last one deletes it). `deleted` once the server confirmed it, `waiting` while
 * it waits in `relay.delete` (offline, or the server paused).
 */
export async function turnRelayOff(rt: Runtime): Promise<"deleted" | "waiting"> {
  const keeper = rt.deps.relaySetup;
  await keeper?.leave();
  await relayOff(rt);
  if (!rt.device.demo) await rt.deps.relay?.cleanUp?.();
  return (await keeper?.deletionsWaiting()) ? "waiting" : "deleted";
}

/** "Vom Server löschen": every file and every device's credential go on the server, and the relay is off here. */
export async function deleteRelayOnServer(rt: Runtime): Promise<RelayOutcome> {
  const keeper = keeperOf(rt);
  if ("reason" in keeper) return keeper;
  const deleted = await keepProblem(rt, await keeper.deleteSpace());
  if (deleted.kind === "ok") await relayOff(rt);
  return deleted;
}

/**
 * "Alle Geräte trennen und neu verbinden": this device sets up a new space with a new S, then the old one goes on the server (where
 * the keeper can: else the old one goes first). A device that was removed keeps the old S but can read nothing new; the others
 * join again with a code.
 */
export async function reconnectRelay(rt: Runtime, label: string): Promise<RelayOutcome> {
  const keeper = keeperOf(rt);
  if ("reason" in keeper) return keeper;
  if (!keeper.canCreate()) return failedWith("unsupported");
  const consent = rt.device.relay.consent ?? undefined;
  if (keeper.reconnect) {
    // The new space first: a setup that fails leaves the old one as it was, the switch and the marks too.
    const made = await keepProblem(rt, await keeper.reconnect(label));
    if (made.kind === "ok") await switchOn(rt, 1, consent);
    return made;
  }
  const deleted = await keepProblem(rt, await keeper.deleteSpace());
  if (deleted.kind !== "ok") return deleted;
  await relayOff(rt);
  return setUpRelay(rt, label, consent);
}
