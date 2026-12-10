import type { ClosedServices, ConnectionsSnapshot } from "../../state/connections";

/**
 * The services a page's eduVPN notice names, or null for no notice. The last refresh found ILIAS or Alma closed to this network;
 * once a running refresh has read something from them, the student is connected and the notice goes at once, not when the run
 * ends (Philip, 30.11.: it stayed through "Unterlagen 13/13" and confused a student already on eduVPN). If the run still finds a
 * service closed, its end brings the notice back.
 */
export function vpnClosed({ refresh, uniLogin }: Pick<ConnectionsSnapshot, "refresh" | "uniLogin">): ClosedServices | null {
  if (refresh.problem !== "vpn-required" || !uniLogin.stored) return null;
  if (refresh.running && refresh.connected) return null;
  // A state kept from before the services were recorded names both: the remedy is the same.
  return refresh.closed ?? "both";
}
