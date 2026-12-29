/**
 * The live channel (`../live.ts`) on the server: the route that opens it and the hub that holds a space's open sockets. The hub's
 * platform is given (`RelayLive`): a Durable Object per space in the Worker (`apps/connector/src/syncSpace.ts`), memory in the
 * fake. It keeps nothing: what it says comes from the request that rang it, and a hub that was evicted knows its devices again from
 * their sockets. Without one (`RelayDeps.live` absent) the route answers 404 `no_live` and the devices look now and then.
 */
import { LIVE_REMOVED, LIVE_REPLACED, type LiveMessage } from "../live";
import { authenticate } from "./auth";
import type { RelayDeps } from "./deps";
import { refusal, type RelayRequest, type RelayResponse } from "./http";

/** A space's hub, by the space's id. */
export interface RelayLive {
  /** Opens a socket for the device in `slot`, `seq` the space's `list_seq` now; the platform's own 101 answer. Rejects without one. */
  connect(space: string, slot: string, seq: number): Promise<unknown>;
  /** The files changed: every open device but the one in `slot`, which changed them, hears of `seq`. */
  changed(space: string, slot: string, seq: number): Promise<void>;
  /** The device in `slot` left the space; null: the space was deleted. */
  removed(space: string, slot: string | null): Promise<void>;
}

/** An open socket of the hub's. */
export interface LiveSocket {
  slot: string;
  send(text: string): void;
  close(code: number, reason: string): void;
}

export interface LiveHub {
  /**
   * `socket` is open (and among `sockets`, the older ones of its device ended before: `replaced`): it hears `seq`, and the others
   * hear of it.
   */
  joined(socket: LiveSocket, seq: number): void;
  changed(slot: string, seq: number): void;
  removed(slot: string | null): void;
  /** The device in `slot` opens a new line: its older ones end. */
  replaced(slot: string): void;
  /** A socket closed (and is no longer among `sockets`). */
  left(): void;
}

/** The hub's rules over the sockets open now. */
export function liveHub(sockets: () => readonly LiveSocket[]): LiveHub {
  // The latest number heard here: a change that rang between a device's credential check and its socket would else be lost to it.
  let latest = 0;
  const say = (socket: LiveSocket, message: LiveMessage) => {
    try {
      socket.send(JSON.stringify(message));
    } catch {
      // Closing already: it connects again and hears the number then.
    }
  };
  const othersOf = (slot: string) => new Set(sockets().flatMap((one) => (one.slot === slot ? [] : [one.slot]))).size;
  const close = (socket: LiveSocket, code: number, reason: string) => {
    say(socket, { end: code });
    try {
      socket.close(code, reason);
    } catch {
      // Closed already.
    }
  };
  return {
    joined(socket, seq) {
      latest = Math.max(latest, seq);
      say(socket, { seq: latest, others: othersOf(socket.slot) });
      for (const one of sockets()) if (one.slot !== socket.slot) say(one, { others: othersOf(one.slot) });
    },
    changed(slot, seq) {
      latest = Math.max(latest, seq);
      for (const one of sockets()) if (one.slot !== slot) say(one, { seq: latest });
    },
    removed(slot) {
      for (const one of sockets()) if (slot === null || one.slot === slot) close(one, LIVE_REMOVED, "removed");
    },
    replaced(slot) {
      for (const one of sockets()) if (one.slot === slot) close(one, LIVE_REPLACED, "replaced");
    },
    left() {
      for (const one of sockets()) say(one, { others: othersOf(one.slot) });
    },
  };
}

/** `GET /v1/sync/live`: the device's socket. It counts as one of the device's requests, however long it stays open. */
export async function liveRoute(deps: RelayDeps, request: RelayRequest): Promise<RelayResponse> {
  if ((request.header("upgrade") ?? "").toLowerCase() !== "websocket")
    return refusal(426, "upgrade_required", {}, { upgrade: "websocket" });
  const auth = await authenticate(deps, request);
  if (auth.kind === "refused") return auth.response;
  // After the credential: a refusal before it would count as a stranger's, and those have a cap for all devices together.
  if (!deps.live) return refusal(404, "no_live");
  const { space, slot, listSeq } = auth.device;
  try {
    return { status: 101, headers: {}, body: null, upgraded: await deps.live.connect(space, slot, listSeq) };
  } catch {
    deps.log({ relay: "live_failed" });
    return refusal(503, "live_failed");
  }
}

/** Rings the hub after an answer, never holding it up or failing it: a device that misses it looks at its next sync. */
export function ring(
  deps: RelayDeps,
  context: { waitUntil(promise: Promise<unknown>): void },
  work: (live: RelayLive) => Promise<void>,
): void {
  if (!deps.live) return;
  const live = deps.live;
  context.waitUntil(
    Promise.resolve()
      .then(() => work(live))
      .catch(() => deps.log({ relay: "live_failed" })),
  );
}
