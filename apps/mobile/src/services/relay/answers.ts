/**
 * What this device keeps of a refusal of the relay: the package's one reading of the server's answers (`refusalOf`, docs/relay.md
 * › Limits, › Budgets and the brake), kept in `relay.standing` so the sync and the setup steps obey it alike, across launches.
 */
import { refusalOf, type RelayCredential, type RelayPlatform, type Refusal } from "@studium-autopilot/relay";
import type { RelayHttpAnswer } from "../../native/relayHttp";
import type { RelayKeychain, RelayStanding } from "./keychain";

/**
 * Keeps what a refusal asks of `credential` in `relay.standing` (a pause for its scope, or that the server no longer knows it), and
 * says what it was.
 */
export async function obeyRefusal(
  keychain: RelayKeychain,
  platform: RelayPlatform,
  held: { credential: RelayCredential; standing: RelayStanding },
  answer: RelayHttpAnswer,
  now: number,
): Promise<Refusal> {
  const { credential, standing } = held;
  const refusal = refusalOf(platform, answer, now);
  if (refusal.kind === "pause" && refusal.scope === "all")
    await keychain.saveStanding(credential, { ...standing, pausedUntil: refusal.until });
  if (refusal.kind === "pause" && refusal.scope === "writes")
    await keychain.saveStanding(credential, { ...standing, writesPausedUntil: refusal.until });
  if (refusal.kind === "removed") await keychain.saveStanding(credential, { ...standing, removed: true });
  return refusal;
}
