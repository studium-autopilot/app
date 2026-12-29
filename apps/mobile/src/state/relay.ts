/**
 * The relay's part of the store contract (`store.ts`): what Einstellungen › Unterlagen und Daten › "Deine Daten" and the sheet
 * `/abgleich` show of it, and what they can do (`services/relay/`). S, T and a join code never
 * reach the snapshot: a code goes only to the sheet that asked for it.
 */
import type { Member } from "@studium-autopilot/relay";
import type { CodeOutcome, JoinOutcome, MembersOutcome, RelayFailure, RelayOutcome } from "../services/relay/keeper";
import type { SyncStatus } from "./store";

export type { CodeOutcome, JoinOutcome, Member, MembersOutcome, RelayFailure, RelayOutcome };

export interface RelayStatus extends SyncStatus {
  /** How many devices the space had when the last full listing or device list said; null: not known. */
  devices: number | null;
  /** Whether the space is of class `open` (it ends after 24 hours with one device), as the last full listing said; null: not known. */
  open: boolean | null;
  /** The student agreed to a consent that names own pages, so they go too (`RELAY_PAGES_CONSENT_VERSION`). */
  pages: boolean;
  /** This device can start a space (App Attest: iPhone and iPad); without it, only a code joins it to one. */
  canCreate: boolean;
}

export interface RelayActions {
  /** "Zustimmen" on a page of the student's own, where the relay is on from before pages: they go from now on. */
  agreeToPages(): Promise<void>;
  /** "Zustimmen und einrichten"; `label` names this device in the list. A first sync follows. */
  setUpRelay(label: string): Promise<RelayOutcome>;
  /** "Zustimmen und verbinden" with the code typed; a first sync follows. */
  joinRelay(code: string, label: string): Promise<JoinOutcome>;
  /** "Gerät hinzufügen", "Neuer Code". */
  issueRelayCode(label: string): Promise<CodeOutcome>;
  /** The devices in the space; `since` the list's number the screen holds. */
  relayDevices(since: number | null): Promise<MembersOutcome>;
  /** "Entfernen". */
  removeRelayDevice(slot: string): Promise<RelayOutcome>;
  /** The switch off: this device leaves (the last one deletes everything on the server). */
  turnRelayOff(): Promise<"deleted" | "waiting">;
  /** "Alle Geräte trennen und neu verbinden". */
  reconnectRelay(label: string): Promise<RelayOutcome>;
  /** "Vom Server löschen". */
  deleteRelayOnServer(): Promise<RelayOutcome>;
}
