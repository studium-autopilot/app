/**
 * The device's end of the relay's live channel (`GET /v1/sync/live`, packages/relay `live.ts`): one WebSocket while the app is in
 * front, over which the server says that another device changed the files and how many others are open. What is said is only a
 * reason to sync, which lists and reads as always; so a line that breaks costs time, never data, and after each new connection the
 * number in its first message shows whether something was missed.
 *
 * - The device token goes only into the upgrade request's `Authorization` header, read from the secret store right before it, and
 *   only to the relay's own address (`relayLiveDial`).
 * - A line is taken for dead when a sign of life isn't answered: a phone that changed networks hears of no close.
 * - A line that breaks is made again after the waits of `RECONNECT_MS`, which start over only once a line stood long enough to
 *   answer a sign of life: each connection counts against the device's day of requests, and a network that lets one open and then
 *   kills it would else use that day up in minutes. One the server refuses waits the same way; the sync looks for changes itself
 *   meanwhile (`SyncWork`). Once the relay answers a request again after one it didn't, the network is back: it opens at once
 *   (`online`), not after the last wait, which is half an hour for a PC that slept.
 */
import {
  authorizationOf,
  LIVE_PING,
  LIVE_PONG,
  LIVE_REMOVED,
  LIVE_ROUTE,
  liveMessageOf,
  SYNC_PREFIX,
  type RelayCredential,
} from "@studium-autopilot/relay";
import type { LiveState } from "../syncBackend";

export const RECONNECT_MS: readonly number[] = [
  1_000,
  3_000,
  10_000,
  30_000,
  2 * 60_000,
  5 * 60_000,
  15 * 60_000,
  30 * 60_000,
];
/** How often a sign of life goes, and how long its answer may take. */
export const PING_EVERY_MS = 45_000;
export const PONG_WITHIN_MS = 10_000;
/** An opening that hasn't come within this is given up. */
export const OPEN_WITHIN_MS = 15_000;

export interface LiveHandlers {
  opened(): void;
  message(text: string): void;
  /** Once, whether it had opened or not; `code` 1006 where the platform doesn't say. */
  closed(code: number): void;
}

export interface LiveLine {
  send(text: string): void;
  close(): void;
}

/** Opens the channel with the device's `Authorization`. */
export type LiveDial = (authorization: string, handlers: LiveHandlers) => LiveLine;

/** What of a platform's WebSocket this uses (React Native's, Node's). */
export interface PlatformSocket {
  onopen: ((event: never) => void) | null;
  onmessage: ((event: { data?: unknown }) => void) | null;
  onclose: ((event: { code?: number }) => void) | null;
  onerror: ((event: never) => void) | null;
  send(text: string): void;
  close(): void;
}

const ORIGIN = /^https:\/\/([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)$/;

/** The channel at `origin` (`RELAY_ORIGIN`), over TLS only, by the platform's WebSocket with the header it is given. */
export function relayLiveDial(
  origin: string,
  open: (url: string, headers: Readonly<Record<string, string>>) => PlatformSocket,
): LiveDial {
  const host = ORIGIN.exec(origin)?.[1];
  return (authorization, handlers) => {
    let done = false;
    const closed = (code: number) => {
      if (done) return;
      done = true;
      handlers.closed(code);
    };
    if (!host) {
      queueMicrotask(() => closed(1006));
      return { send: () => undefined, close: () => undefined };
    }
    const socket = open(`wss://${host}${SYNC_PREFIX}${LIVE_ROUTE}`, { Authorization: authorization });
    socket.onopen = () => handlers.opened();
    socket.onmessage = (event) => {
      if (typeof event.data === "string") handlers.message(event.data);
    };
    socket.onclose = (event) => closed(event.code ?? 1006);
    // A close follows an error where the platform says so; Node's refused upgrade says only the error.
    socket.onerror = () => closed(1006);
    return {
      send: (text) => socket.send(text),
      close: () => {
        done = true;
        socket.close();
      },
    };
  };
}

export interface LiveChannelDeps {
  dial: LiveDial;
  /** The device's credential when the relay may be asked now; null: no space, removed, or paused. */
  credential(): Promise<RelayCredential | null>;
  /** The number of the listing this device holds: the same one in a message brings nothing. */
  seq(): number | null;
  /** The files changed, or this device was removed: sync. */
  changed(): void;
  /** The line or the others changed. */
  state(live: Pick<LiveState, "connected" | "others">): void;
}

export interface LiveChannel {
  /** Whether the app is in front with the relay on. */
  set(on: boolean): void;
  /** The relay can be reached again: a line that waits to be opened is opened now. */
  online(): void;
}

export function liveChannel(deps: LiveChannelDeps): LiveChannel {
  let on = false;
  /** Counts the lines, so nothing a line given up says later is heard. */
  let current = 0;
  let line: LiveLine | null = null;
  let failures = 0;
  /** Between two tries. */
  let waits = false;
  let timers: ReturnType<typeof setTimeout>[] = [];

  const later = (work: () => void, ms: number) => void timers.push(setTimeout(work, ms));
  const drop = () => {
    current++;
    timers.forEach(clearTimeout);
    timers = [];
    waits = false;
    line?.close();
    line = null;
  };
  const again = () => {
    drop();
    deps.state({ connected: false, others: 0 });
    if (!on) return;
    later(() => void connect(), RECONNECT_MS[Math.min(failures, RECONNECT_MS.length - 1)] ?? 0);
    failures++;
    waits = true;
  };

  async function connect(): Promise<void> {
    const mine = ++current;
    waits = false;
    const live = () => on && current === mine;
    const credential = await deps.credential().catch(() => null);
    if (!live()) return;
    if (credential === null) return again();
    let pong: ReturnType<typeof setTimeout> | null = null;
    const ping = () => {
      try {
        line?.send(LIVE_PING);
      } catch {
        return again();
      }
      pong = setTimeout(() => live() && again(), PONG_WITHIN_MS);
      timers.push(pong);
    };
    const opening = setTimeout(() => live() && again(), OPEN_WITHIN_MS);
    timers.push(opening);
    const ended = (code: number) => {
      if (!live()) return;
      // Taken out of the space: the next sync hears it from the server and says so.
      if (code === LIVE_REMOVED) deps.changed();
      again();
    };
    const handlers: LiveHandlers = {
      opened: () => undefined,
      message(text) {
        if (!live()) return;
        if (text === LIVE_PONG) {
          if (pong) clearTimeout(pong);
          failures = 0;
          timers = [];
          later(ping, PING_EVERY_MS);
          return;
        }
        const word = liveMessageOf(text);
        if (word.kind === "unknown") return;
        const { message } = word;
        if (message.end !== undefined) return ended(message.end);
        // The first message is the server's word that the line stands.
        if (timers.includes(opening)) {
          clearTimeout(opening);
          timers = [];
          later(ping, PING_EVERY_MS);
        }
        if (message.others !== undefined) deps.state({ connected: true, others: message.others });
        if (message.seq !== undefined && message.seq !== deps.seq()) deps.changed();
      },
      closed: ended,
    };
    try {
      line = deps.dial(authorizationOf(credential), handlers);
    } catch {
      again();
    }
  }

  return {
    set(next) {
      if (next === on) return;
      on = next;
      failures = 0;
      if (on) return void connect();
      drop();
      deps.state({ connected: false, others: 0 });
    },
    online() {
      if (!on || !waits) return;
      failures = 0;
      drop();
      void connect();
    },
  };
}
