/**
 * Our sync relay as a `SyncBackend` (docs/relay.md): the same files as through iCloud, each sealed on this
 * device under keys derived from the space key S before it leaves (`@studium-autopilot/relay`: envelope, names hidden behind
 * pathIds), so the server holds nothing it can open. S and the device token T are read from the Keychain (`keychain.ts`) for the
 * work that needs them; T goes only into the requests' `Authorization` header, S into no request at all.
 * - Every request has a time limit (`relayHttp.ts`): a listing that runs out is `unavailable` (`offline`), a read `pending`, a
 *   write `failed`, so a hung relay never holds an iCloud sync back behind the one lock (`state/syncLock.ts`).
 * - A listing asks with `If-None-Match` and the number of the listing the device holds; a 304 is `unchanged`. A listing is always
 *   complete: it shows every file whose name opens as of its `list_seq`, read in one batch on the server.
 * - A refusal is obeyed for its scope until its `retry-after` (the package's `refusalOf`, kept by `answers.ts`), also across launches (`relay.standing`): nothing is
 *   sent while every request is paused, no upload while uploads are, and nothing after the server said it no longer knows this
 *   device. Whether the space is full comes from the last upload's answer, without a request.
 * - While the app is in front one WebSocket says when another device changed the files (`live.ts`), so its change is here in seconds.
 */
import { berlinToday, type Clock } from "@studium-autopilot/core";
import {
  authorizationOf,
  deriveSpaceKeys,
  deviceGone,
  fileMissing,
  holds,
  NAME_HEADER,
  pathIdOf,
  refusalOf,
  sealFile,
  sealName,
  type RelayCredential,
  type RelayPlatform,
  type Refusal,
  type SpaceKeys,
  type SpaceSecret,
} from "@studium-autopilot/relay";
import type { SecretStore } from "../secretStore";
import type { RelayHttp, RelayHttpAnswer, RelayHttpRequest } from "./relayHttp";
import type { LiveState, SyncBackend, SyncList, SyncRead, SyncWrite } from "../syncBackend";
import { obeyRefusal } from "./answers";
import { relayKeychain, type RelayStanding } from "./keychain";
import { listingOf } from "./listing";
import { liveChannel, type LiveDial } from "./live";
import { openRead } from "./opening";

/** The relay's only address: the connector's host, below `/v1/sync/` (docs/relay.md). */
export const RELAY_ORIGIN = "https://mcp.studium-autopilot.de";

/** A listing that hasn't come within this is `offline`, as iCloud's own listing falls back after 15 s. */
export const LIST_MS = 15_000;
/** A read waits at most what the sync gives it; one given less than this isn't sent at all (it couldn't come in time). */
export const MIN_READ_MS = 2_000;
/** A small request (a read, a deletion) and the shortest upload. */
export const REQUEST_MS = 20_000;
/** An upload gets longer by its size, as at least 100 kB/s: a 4 MB file 42 s (`MAX_RELAY_REQUEST_MS` caps it). */
const SLOWEST_BYTES_PER_MS = 100;

export interface RelayBackendDeps {
  /** HTTP to the relay only (`native/relayHttp.ts`). */
  http: RelayHttp;
  /** The crypto the relay's formats need (`native/sealing.ts`'s `relayPlatform` on a device). */
  platform: RelayPlatform;
  /** The Keychain: `relay.space`, `relay.standing`, `relay.delete`. */
  secrets: SecretStore;
  clock: Clock;
  /** Opens the live channel (`relayLiveDial`); absent: a platform without WebSockets, which looks for changes now and then. */
  dial?: LiveDial;
}

type Held = { space: SpaceSecret; standing: RelayStanding };

export function relayBackend(deps: RelayBackendDeps): SyncBackend {
  const keychain = relayKeychain(deps.secrets);
  const now = () => deps.clock.now();
  let derived: { space: string; key: Uint8Array; keys: SpaceKeys } | null = null;
  /** The last upload's answer said there is no room (design §3: `full()` without a request). */
  let lastPutFull = false;
  /** The `list_seq` this device's last listing or own upload left it at: the same one over the live line brings nothing. */
  let lastSeq: number | null = null;
  let line: LiveState = { connected: false, others: 0, left: null, leftOn: null };
  /** The slot `line.left` is of. */
  let slot: string | undefined;
  const heardChange = new Set<(devices: readonly string[] | null) => void>();
  const heardLive = new Set<(state: LiveState) => void>();
  const setLive = (patch: Partial<LiveState>) => {
    line = { ...line, ...patch };
    for (const heard of heardLive) heard(line);
  };

  const held = async (): Promise<Held | null> => {
    const space = await keychain.space();
    // Another space, or none: nothing derived from the one before, nor its last upload's answer, holds for it.
    if (space?.space !== derived?.space) {
      derived = null;
      lastPutFull = false;
      lastSeq = null;
    }
    // The day's uploads are the slot's: this device may have come back to the same space with a new one.
    if (space?.slot !== slot) {
      slot = space?.slot;
      line = { ...line, left: null, leftOn: null };
    }
    return space ? { space, standing: await keychain.standing(space) } : null;
  };
  const pausedAll = (standing: RelayStanding) => holds(standing.pausedUntil, now());
  const pausedWrites = (standing: RelayStanding) => pausedAll(standing) || holds(standing.writesPausedUntil, now());

  /** The keys from S, derived once per key and kept in memory only. */
  async function keysOf(space: SpaceSecret): Promise<SpaceKeys | null> {
    const same =
      derived?.space === space.space &&
      derived.key.length === space.key.length &&
      derived.key.every((byte, i) => byte === space.key[i]);
    if (derived && same) return derived.keys;
    const result = await deriveSpaceKeys(deps.platform, space.key);
    if (result.kind !== "ok") return null;
    derived = { space: space.space, key: space.key, keys: result.keys };
    return result.keys;
  }

  /** The last request got no answer. */
  let unreached = false;
  const send = async (
    credential: RelayCredential,
    request: Omit<RelayHttpRequest, "headers"> & { headers?: Record<string, string> },
  ) => {
    const headers = { ...request.headers, authorization: authorizationOf(credential) };
    const answer = await deps.http({ ...request, headers });
    if (answer && unreached) channel?.online();
    unreached = !answer;
    return answer;
  };

  /** Keeps what a refusal asks for (`relay.standing`), and says what it was. */
  const obey = (credential: RelayCredential, standing: RelayStanding, answer: RelayHttpAnswer): Promise<Refusal> =>
    obeyRefusal(keychain, deps.platform, { credential, standing }, answer, now());

  /** Why the relay can't be used now without sending anything, or null when it can. */
  const notNow = (state: Held | null): Extract<SyncList, { kind: "unavailable" }> | null => {
    if (!state) return { kind: "unavailable", reason: "no-key" };
    if (state.standing.removed) return { kind: "unavailable", reason: "removed" };
    return pausedAll(state.standing) ? { kind: "unavailable", reason: "paused" } : null;
  };

  const channel = deps.dial
    ? liveChannel({
        dial: deps.dial,
        async credential() {
          const now = await held();
          return now && notNow(now) === null ? now.space : null;
        },
        seq: () => lastSeq,
        changed: () => heardChange.forEach((heard) => heard(null)),
        state: (live) => setLive(live),
      })
    : null;

  return {
    skipEchoWrites: true,
    newsFirst: true,
    async availability() {
      const state = await held();
      return notNow(state) ?? { kind: "ready", account: (state as Held).space.space };
    },
    async list(since) {
      const state = await held();
      const refused = notNow(state);
      if (refused) return refused;
      const { space, standing } = state as Held;
      const keys = await keysOf(space);
      if (!keys) return { kind: "unavailable", reason: "no-key" };
      const answer = await send(space, {
        method: "GET",
        path: "files",
        headers: since === null ? {} : { "if-none-match": `"${since}"` },
        timeoutMs: LIST_MS,
      });
      if (!answer) return { kind: "unavailable", reason: "offline" };
      if (answer.status === 304) {
        // A 304 answers only the number this device asked with; anything else (no number asked, another ETag) isn't a listing.
        // Cloudflare's edge may weaken an ETag (`W/"7"`), as the server's own check allows.
        const etag = answer.header("etag")?.trim().replace(/^W\//, "") ?? null;
        if (since === null || (etag !== null && etag !== `"${since}"`)) return { kind: "unavailable" };
        lastSeq = since;
        return { kind: "unchanged" };
      }
      if (answer.status === 200) {
        const listing = await listingOf(deps.platform, keys, space.space, answer.body);
        if (!listing) return { kind: "unavailable" };
        lastSeq = listing.seq;
        return { kind: "listing", ...listing };
      }
      const refusal = await obey(space, standing, answer);
      if (refusal.kind === "removed") return { kind: "unavailable", reason: "removed" };
      return refusal.kind === "pause" && refusal.scope === "all"
        ? { kind: "unavailable", reason: "paused" }
        : { kind: "unavailable" };
    },
    async read(file, timeoutMs): Promise<SyncRead> {
      if (!(timeoutMs >= MIN_READ_MS)) return { kind: "pending" };
      const state = await held();
      const refused = notNow(state);
      if (refused) return { kind: "refused", reason: refused.reason ?? "no-key" };
      const { space, standing } = state as Held;
      const keys = await keysOf(space);
      const path = keys ? await pathIdOf(deps.platform, keys, file.device, file.name) : null;
      if (!keys || path?.kind !== "ok") return { kind: "failed" };
      const answer = await send(space, {
        method: "GET",
        path: `files/${path.pathId}`,
        timeoutMs: Math.min(timeoutMs, REQUEST_MS),
      });
      if (!answer) return { kind: "pending" };
      // Only the relay's own word that the file isn't there: the relay switched off answers 404 too, and says nothing of it.
      if (fileMissing(deps.platform, answer)) return { kind: "missing" };
      if (answer.status !== 200) {
        // The server no longer knows this device, or takes no request now: the sync says so at once.
        const refusal = await obey(space, standing, answer);
        if (refusal.kind === "removed") return { kind: "refused", reason: "removed" };
        return refusal.kind === "pause" && refusal.scope === "all"
          ? { kind: "refused", reason: "paused" }
          : { kind: "pending" };
      }
      // A body that doesn't open is never taken for the file. Bytes that never will count as read; a transfer or a platform that
      // failed doesn't (`opening.ts`).
      return openRead(deps.platform, keys, { space: space.space, device: file.device, name: file.name }, answer.body);
    },
    async write(device, name, text): Promise<SyncWrite> {
      const state = await held();
      if (!state) return { kind: "failed" };
      if (state.standing.removed) return { kind: "removed" };
      const { space, standing } = state;
      if (pausedAll(standing)) return { kind: "paused" };
      if (pausedWrites(standing)) return { kind: "writes-paused" };
      const keys = await keysOf(space);
      if (!keys) return { kind: "failed" };
      const ref = { space: space.space, device, name };
      const [sealed, named] = [
        await sealFile(deps.platform, keys, ref, text),
        await sealName(deps.platform, keys, ref),
      ];
      if (sealed.kind === "too-large") return { kind: "full" };
      if (sealed.kind !== "sealed" || named.kind !== "sealed") return { kind: "failed" };
      const answer = await send(space, {
        method: "PUT",
        path: `files/${named.pathId}`,
        headers: {
          "content-type": "application/octet-stream",
          "content-length": String(sealed.bytes.length),
          [NAME_HEADER]: named.sealedName,
        },
        body: sealed.bytes,
        timeoutMs: Math.max(REQUEST_MS, sealed.bytes.length / SLOWEST_BYTES_PER_MS),
      });
      if (!answer) return { kind: "failed" };
      if (answer.status === 200) {
        const stored = storedOf(answer.body);
        if (!stored) return { kind: "failed" };
        lastPutFull = false;
        // Another device's change between the two stays unheard of here, so its number still brings a sync.
        if (lastSeq !== null && stored.listSeq === lastSeq + 1) lastSeq = stored.listSeq;
        const leftOn = berlinToday(deps.clock);
        if (stored.left !== line.left || leftOn !== line.leftOn) setLive({ left: stored.left, leftOn });
        return { kind: "ok", version: String(stored.version), seq: stored.listSeq };
      }
      const refusal = await obey(space, standing, answer);
      if (refusal.kind === "full") lastPutFull = true;
      if (refusal.kind === "removed") return { kind: "removed" };
      if (refusal.kind === "pause") return { kind: refusal.scope === "all" ? "paused" : "writes-paused" };
      return refusal.kind === "full" ? { kind: "full" } : { kind: "failed" };
    },
    full: async () => lastPutFull,
    onChange(listener) {
      heardChange.add(listener);
      return () => void heardChange.delete(listener);
    },
    ...(channel
      ? {
          live(on: boolean) {
            channel.set(on);
            // A page that loaded again (the Windows app) asks for what already is: it hears how the line stands.
            setLive({});
          },
          onLive(listener: (state: LiveState) => void) {
            heardLive.add(listener);
            return () => void heardLive.delete(listener);
          },
        }
      : {}),
    async cleanUp() {
      const state = await held();
      if (state && pausedAll(state.standing)) return;
      if (holds(await keychain.deletionsPausedUntil(), now())) return;
      for (const credential of await keychain.pendingDeletions()) {
        const answer = await send(credential, {
          method: "DELETE",
          path: `devices/${credential.slot}`,
          timeoutMs: REQUEST_MS,
        });
        // Without an answer the relay is out of reach for the others too: all wait for the next time.
        if (!answer) return;
        // Deleted now, or before (its slot or space gone): it no longer waits.
        if (deviceGone(deps.platform, answer)) {
          await keychain.deleted(credential);
          continue;
        }
        // A pause for every request (the relay off, the device's day used up): no deletion goes until its retry-after.
        const refusal = refusalOf(deps.platform, answer, now());
        if (refusal.kind === "pause" && refusal.scope === "all") return keychain.pauseDeletions(refusal.until);
      }
    },
  };
}

/** A PUT's answer, `{version, list_seq, left}`; null for anything else. `left` null: a server that doesn't say. */
function storedOf(body: Uint8Array): { version: number; listSeq: number; left: number | null } | null {
  try {
    const value = JSON.parse(new TextDecoder().decode(body)) as {
      version?: unknown;
      list_seq?: unknown;
      left?: unknown;
    };
    const { version, list_seq: listSeq, left } = value;
    return Number.isSafeInteger(version) && Number.isSafeInteger(listSeq)
      ? {
          version: version as number,
          listSeq: listSeq as number,
          left: Number.isSafeInteger(left) ? (left as number) : null,
        }
      : null;
  } catch {
    return null;
  }
}
