/**
 * The connector's secrets on this device, one Keychain item each (`native/expoSecrets.ts`: after first unlock, this device only,
 * so a background upload reads them while the phone is locked, and they never reach another device or a backup):
 * `connector.link`, the live link (its id, the upload secret U and the key K), written once the server answered; and
 * `connector.delete`, a link that "Alle trennen und löschen" couldn't delete yet (offline), kept only to delete it with. Nothing
 * here is ever logged, shown or put into the snapshot.
 */
import { base64url, fromBase64url, type Credential } from "@studium-autopilot/connector/client";
import type { SecretStore } from "../../native/credentials";

const LINK = "connector.link";
const PENDING_DELETE = "connector.delete";

export interface StoredLink extends Credential {
  /** K, 32 bytes. */
  key: Uint8Array;
}

function read(text: string | null): StoredLink | null {
  if (text === null) return null;
  try {
    const value = JSON.parse(text) as { v?: unknown; id?: unknown; secret?: unknown; key?: unknown };
    if (
      value.v !== 1 ||
      typeof value.id !== "string" ||
      typeof value.secret !== "string" ||
      typeof value.key !== "string"
    )
      return null;
    const key = fromBase64url(value.key);
    return key?.length === 32 ? { linkId: value.id, secret: value.secret, key } : null;
  } catch {
    return null;
  }
}

const write = (link: StoredLink) =>
  JSON.stringify({ v: 1, id: link.linkId, secret: link.secret, key: base64url(link.key) });

export interface ConnectorKeychain {
  link(): Promise<StoredLink | null>;
  saveLink(link: StoredLink): Promise<void>;
  /** The link to delete on the server once it answers; the live item goes. */
  markForDeletion(link: StoredLink): Promise<void>;
  pendingDeletion(): Promise<StoredLink | null>;
  /** The link that waited is deleted on the server. */
  deleted(): Promise<void>;
  /** The live link is gone on the server; one that waits to be deleted stays until it is. */
  dropLink(): Promise<void>;
}

export function connectorKeychain(store: SecretStore): ConnectorKeychain {
  return {
    link: async () => read(await store.get(LINK)),
    saveLink: (link) => store.set(LINK, write(link)),
    async markForDeletion(link) {
      await store.set(PENDING_DELETE, write(link));
      await store.delete(LINK);
    },
    pendingDeletion: async () => read(await store.get(PENDING_DELETE)),
    deleted: () => store.delete(PENDING_DELETE),
    dropLink: () => store.delete(LINK),
  };
}
