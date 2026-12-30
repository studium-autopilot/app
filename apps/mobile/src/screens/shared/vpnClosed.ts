import type { ClosedServices, ConnectionsSnapshot } from "../../state/connections";

/**
 * The services a page's eduVPN notice names, or null for no notice. Only a finished refresh that found ILIAS or Alma closed to
 * this network shows it: while a refresh runs, the last one's finding is old news (Philip, 13.12.: it showed at every app start
 * and pull, though the student was connected and the run then went through). If the run finds a service closed again, its end
 * brings the notice back, within the 15 s a silent host gets for its first answer. A run of the open app's own check leaves it
 * standing (`silent`).
 */
export function vpnClosed({
  refresh,
  uniLogin,
}: Pick<ConnectionsSnapshot, "refresh" | "uniLogin">): ClosedServices | null {
  if (refresh.problem !== "vpn-required" || !uniLogin.stored || (refresh.running && !refresh.silent)) return null;
  // A state kept from before the services were recorded names both: the remedy is the same.
  return refresh.closed ?? "both";
}
