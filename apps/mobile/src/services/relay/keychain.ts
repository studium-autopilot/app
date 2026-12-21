/**
 * The relay's items on this device, one Keychain item each (`native/expoSecrets.ts`: after first unlock, this device only, so a
 * background sync reads them while the phone is locked, and they never reach another device or a backup):
 * - `relay.space`: the space this device is in, its slot, its device token T and the space key S (docs/relay.md). S and T are
 *   read from here right before the work that needs them; they are never logged, shown, stored elsewhere or put into the snapshot.
 * - `relay.delete`: devices to delete on the server once it answers (one an earlier install of the app left, R4's "off"
 *   while offline), kept with their credential only: S goes, nothing is ever opened with it again; and when a pause the server
 *   asked of a deletion ends, until which none is sent (`relay.standing`'s rules: at most `MAX_PAUSE_MS` ahead).
 * - `relay.standing`: what the server last said of this device's credential, so nothing is sent while it refuses (docs/sync.md ›
 *   Backend): when its pause ends, for every request or for uploads only, and whether it no longer knows the device. No secret.
 */
import { base64url, fromBase64url } from "@studium-autopilot/connector/client";
import { isRelayId, SPACE_KEY_BYTES, type RelayCredential, type SpaceSecret } from "@studium-autopilot/relay";
import type { SecretStore } from "../../native/credentials";

const SPACE = "relay.space";
const PENDING_DELETE = "relay.delete";
const STANDING = "relay.standing";
/** More waiting deletions than devices a space holds aren't kept: the oldest go (the janitor takes a device after 90 days). */
const MAX_PENDING = 8;
const TOKEN_BYTES = 32;

export interface RelayStanding {
  /** Until then no request goes to the relay (its step 3, a device's day used up, a 503 without a scope). */
  pausedUntil: number | null;
  /** Until then no upload goes (its step 2, the day's uploads used up); lists and reads go on, so the device still receives. */
  writesPausedUntil: number | null;
  /** The server no longer knows this device: another device removed it, or the space was deleted or ran out. */
  removed: boolean;
}

export const NO_STANDING: RelayStanding = { pausedUntil: null, writesPausedUntil: null, removed: false };

/** `<space>.<slot>`: whose standing it is. Not secret: the server and the device values (`account`) hold the space too. */
const holderOf = (credential: RelayCredential): string => `${credential.space}.${credential.slot}`;

const parse = (text: string | null): Record<string, unknown> | null => {
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === "object" && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
};

function credentialOf(value: Record<string, unknown>): RelayCredential | null {
  const { space, slot, token } = value;
  if (typeof space !== "string" || typeof slot !== "string" || typeof token !== "string") return null;
  if (!isRelayId(space) || !isRelayId(slot) || fromBase64url(token)?.length !== TOKEN_BYTES) return null;
  return { space, slot, token };
}

function spaceOf(text: string | null): SpaceSecret | null {
  const value = parse(text);
  if (value?.v !== 1 || typeof value.key !== "string") return null;
  const credential = credentialOf(value);
  const key = fromBase64url(value.key);
  return credential && key?.length === SPACE_KEY_BYTES ? { ...credential, key } : null;
}

const timeOf = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;

/** `relay.delete`: the devices waiting, and when the server's last pause for their deletions ends. */
interface Pending {
  devices: RelayCredential[];
  pausedUntil: number | null;
}

function pendingOf(text: string | null): Pending {
  const value = parse(text);
  if (value?.v !== 1 || !Array.isArray(value.devices)) return { devices: [], pausedUntil: null };
  const devices = value.devices.flatMap((one: unknown) => {
    const credential = typeof one === "object" && one !== null ? credentialOf(one as Record<string, unknown>) : null;
    return credential ? [credential] : [];
  });
  return { devices, pausedUntil: timeOf(value.pausedUntil) };
}

const writePending = ({ devices, pausedUntil }: Pending) =>
  JSON.stringify({
    v: 1,
    devices: devices.slice(-MAX_PENDING).map(({ space, slot, token }) => ({ space, slot, token })),
    pausedUntil,
  });

export interface RelayKeychain {
  space(): Promise<SpaceSecret | null>;
  saveSpace(space: SpaceSecret): Promise<void>;
  /** What the server last said of `credential`; nothing it said of another credential (an earlier space or slot) counts. */
  standing(credential: RelayCredential): Promise<RelayStanding>;
  saveStanding(credential: RelayCredential, standing: RelayStanding): Promise<void>;
  /** The live space goes; its device waits in `relay.delete`, without S, to be deleted on the server. */
  markForDeletion(): Promise<void>;
  /** The live space goes, and nothing waits: only once the server said the space is gone (deleted, or this device removed). */
  forgetSpace(): Promise<void>;
  pendingDeletions(): Promise<RelayCredential[]>;
  /** `credential` is deleted on the server: it no longer waits. */
  deleted(credential: RelayCredential): Promise<void>;
  /** When the server's last pause for the deletions ends (null: none asked); `holds` says whether it still does. */
  deletionsPausedUntil(): Promise<number | null>;
  /** The server refused a deletion with a pause for every request: none is sent before `until`. */
  pauseDeletions(until: number): Promise<void>;
}

export function relayKeychain(store: SecretStore): RelayKeychain {
  const pending = async () => pendingOf(await store.get(PENDING_DELETE));
  return {
    space: async () => spaceOf(await store.get(SPACE)),
    saveSpace: (space) =>
      store.set(
        SPACE,
        JSON.stringify({ v: 1, space: space.space, slot: space.slot, token: space.token, key: base64url(space.key) }),
      ),
    async standing(credential) {
      const value = parse(await store.get(STANDING));
      if (value?.v !== 1 || value.holder !== holderOf(credential)) return NO_STANDING;
      return {
        pausedUntil: timeOf(value.pausedUntil),
        writesPausedUntil: timeOf(value.writesPausedUntil),
        removed: value.removed === true,
      };
    },
    saveStanding: (credential, standing) =>
      store.set(STANDING, JSON.stringify({ v: 1, holder: holderOf(credential), ...standing })),
    async markForDeletion() {
      const value = parse(await store.get(SPACE));
      const live = value?.v === 1 ? credentialOf(value) : null;
      // Even an item this app can't read goes: never left for a later install to find and reuse.
      // A credential queued already (a clearing tried again after the store refused its last step) is queued once.
      const waiting = live ? await pending() : null;
      if (live && waiting && !waiting.devices.some((one) => holderOf(one) === holderOf(live))) {
        await store.set(PENDING_DELETE, writePending({ ...waiting, devices: [...waiting.devices, live] }));
      }
      await store.delete(SPACE);
      await store.delete(STANDING);
    },
    async forgetSpace() {
      await store.delete(SPACE);
      await store.delete(STANDING);
    },
    pendingDeletions: async () => (await pending()).devices,
    async deleted(credential) {
      const waiting = await pending();
      const left = waiting.devices.filter((one) => holderOf(one) !== holderOf(credential));
      if (left.length === 0) await store.delete(PENDING_DELETE);
      else await store.set(PENDING_DELETE, writePending({ ...waiting, devices: left }));
    },
    deletionsPausedUntil: async () => (await pending()).pausedUntil,
    async pauseDeletions(until) {
      const waiting = await pending();
      if (waiting.devices.length > 0) await store.set(PENDING_DELETE, writePending({ ...waiting, pausedUntil: until }));
    },
  };
}
