import type { ConnectionsSnapshot } from "../state/connections";

export type LoginLock = "none" | "refused";

/**
 * Whether a page that needs the Uni-Login shows a lock card: "none" without a stored login (the card stands in for the data),
 * "refused" when the university refused the stored one (the card sits above the last state). Null while the stored login works,
 * is being checked, is paused or waits for the browser: the page keeps its data and the refresh line says why it isn't newer.
 */
export function loginLock(login: ConnectionsSnapshot["uniLogin"]): LoginLock | null {
  if (!login.stored) return "none";
  return login.state === "rejected" ? "refused" : null;
}
